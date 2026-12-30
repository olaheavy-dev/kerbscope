using Kerbscope.Agents.Llm;
using OpenTelemetry;
using OpenTelemetry.Exporter;
using OpenTelemetry.Resources;
using OpenTelemetry.Trace;

namespace Kerbscope.Api;

/// <summary>
/// Sends the records of AI calls to Langfuse (#267), and nothing else. Off until the three settings are given.
/// https://langfuse.com/integrations/native/opentelemetry
/// </summary>
public static class Langfuse
{
    public static void AddLangfuse(this WebApplicationBuilder builder)
    {
        var address = Setting(builder.Configuration, "BaseUrl");
        var project = Setting(builder.Configuration, "ProjectId");
        var key = Setting(builder.Configuration, "SecretKey");
        // No key is off, whatever the other two say: the live server's file sets the address.
        if (key.Length == 0)
        {
            return;
        }

        // No message here holds a value: a key typed in the wrong place would be written to the log.
        if (address.Length == 0 || project.Length == 0)
        {
            throw new InvalidOperationException(
                "Langfuse__SecretKey is set, so Langfuse__BaseUrl and Langfuse__ProjectId must be too. An empty key sends nothing.");
        }

        // The key goes with every send, so only this computer may be asked without encryption.
        if (!Uri.TryCreate(address, UriKind.Absolute, out var uri) ||
            !(uri.Scheme == Uri.UriSchemeHttps || (uri.Scheme == Uri.UriSchemeHttp && uri.IsLoopback)) ||
            uri.PathAndQuery != "/" || uri.Fragment.Length > 0 || uri.UserInfo.Length > 0)
        {
            throw new InvalidOperationException(
                "Langfuse__BaseUrl must be https:// and a host, with no path, query or user name.");
        }

        if (!IsOneWord(project) || !IsOneWord(key))
        {
            throw new InvalidOperationException("Langfuse__ProjectId and Langfuse__SecretKey must have no spaces in them.");
        }

        var traces = new Uri($"{address.TrimEnd('/')}/api/public/otel/v1/traces");
        builder.Services.AddSingleton(new AiCallRecords());
        builder.Services.AddSingleton(services => new LangfuseExport(
            services.GetRequiredService<AiCallRecords>().SourceName, traces, project, key,
            services.GetRequiredService<ILogger<LangfuseExport>>()));
    }

    /// <summary>Starts the sender before the first call, because a record made earlier would be lost.</summary>
    public static void StartLangfuse(this WebApplication app) => app.Services.GetService<LangfuseExport>();

    // Trimmed, because a secret file with a Windows line ending keeps a "\r" (#273).
    private static string Setting(ConfigurationManager configuration, string name) =>
        configuration[$"Langfuse:{name}"]?.Trim() ?? string.Empty;

    private static bool IsOneWord(string value) => value.All(letter => letter is > ' ' and < '\u007f');
}

/// <summary>
/// The sender to Langfuse. It is a tracer of its own that listens to the AI records only, so no web request,
/// address or database query can go there. It cannot slow an answer: a record is put in a queue of a fixed size,
/// another thread sends it, and when the queue is full the record is dropped.
/// </summary>
public sealed class LangfuseExport(string sourceName, Uri traces, string projectId, string secretKey, ILogger logger)
    : IDisposable
{
    private const int SendMilliseconds = 10_000;

    private readonly TracerProvider _provider = Sdk.CreateTracerProviderBuilder()
        // Nothing about the computer, and nothing from OTEL_RESOURCE_ATTRIBUTES.
        .SetResourceBuilder(ResourceBuilder.CreateEmpty().AddService("kerbscope-api", autoGenerateServiceInstanceId: false))
        .SetSampler(new AlwaysOnSampler())
        .AddSource(sourceName)
        .AddOtlpExporter(options =>
        {
            // Langfuse takes no gRPC. With an address set in code, the path of the signal is ours to add:
            // https://github.com/open-telemetry/opentelemetry-dotnet/blob/core-1.22.0/src/OpenTelemetry.Exporter.OpenTelemetryProtocol/README.md
            options.Protocol = OtlpExportProtocol.HttpProtobuf;
            options.Endpoint = traces;
            // OTEL_EXPORTER_OTLP_HEADERS is for our own collector, and may hold its key.
            options.Headers = string.Empty;
            options.TimeoutMilliseconds = SendMilliseconds;
            options.ExportProcessorType = ExportProcessorType.Batch;
            options.BatchExportProcessorOptions = new()
            {
                MaxQueueSize = 256,
                MaxExportBatchSize = 64,
                ScheduledDelayMilliseconds = 5_000,
                ExporterTimeoutMilliseconds = SendMilliseconds
            };
            options.HttpClientFactory = () =>
            {
                var client = new HttpClient(new SendingWatch(logger))
                {
                    Timeout = TimeSpan.FromMilliseconds(SendMilliseconds)
                };
                client.DefaultRequestHeaders.Add("Authorization", $"Bearer {secretKey}");
                client.DefaultRequestHeaders.Add("langfuse-project-id", projectId);
                client.DefaultRequestHeaders.Add("x-langfuse-ingestion-version", "4");
                return client;
            };
        })
        .Build();

    /// <summary>Sends what waits, now.</summary>
    public bool Flush(int milliseconds) => _provider.ForceFlush(milliseconds);

    /// <summary>Sends what waits, and gives up after 5 seconds, so a slow Langfuse does not hold up a stop.</summary>
    public void Dispose() => _provider.Dispose();

    /// <summary>
    /// The exporter says nothing when a send fails, so a wrong key would go unseen. This says so once when sending
    /// stops working, and once when it works again. Only the status code or the kind of error is written.
    /// </summary>
    private sealed class SendingWatch(ILogger logger) : DelegatingHandler(new SocketsHttpHandler { AllowAutoRedirect = false })
    {
        private int _isFailing;

        // Exporter 1.22 sends with Send on .NET, and with SendAsync where Send is not there:
        // https://github.com/open-telemetry/opentelemetry-dotnet/blob/core-1.22.0/src/OpenTelemetry.Exporter.OpenTelemetryProtocol/Implementation/ExportClient/OtlpExportClient.cs
        protected override HttpResponseMessage Send(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            try
            {
                return Note(base.Send(request, cancellationToken));
            }
            catch (Exception error)
            {
                Failed(error.GetType().Name);
                throw;
            }
        }

        protected override async Task<HttpResponseMessage> SendAsync(
            HttpRequestMessage request, CancellationToken cancellationToken)
        {
            try
            {
                return Note(await base.SendAsync(request, cancellationToken));
            }
            catch (Exception error)
            {
                Failed(error.GetType().Name);
                throw;
            }
        }

        private HttpResponseMessage Note(HttpResponseMessage response)
        {
            if (!response.IsSuccessStatusCode)
            {
                Failed($"status {(int)response.StatusCode}");
            }
            else if (Interlocked.Exchange(ref _isFailing, 0) == 1)
            {
                logger.LogInformation("Records of AI calls are reaching Langfuse again.");
            }

            return response;
        }

        private void Failed(string reason)
        {
            if (Interlocked.Exchange(ref _isFailing, 1) == 0)
            {
                logger.LogWarning("Records of AI calls are not reaching Langfuse ({Reason}), and are lost.", reason);
            }
        }
    }
}
