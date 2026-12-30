using System.Collections.Concurrent;
using System.Diagnostics;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Server.Kestrel.Core;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

using OpenTelemetry.Logs;
using OpenTelemetry.Metrics;
using OpenTelemetry.Trace;

namespace Kerbscope.AcceptanceTests;

/// <summary>
/// No number plate, question or AI key reaches a log or a trace (#268). DVLA, DVSA and the AI are stand-ins on real
/// ports, so the .NET HTTP client and its retry library log and trace as they do in production. Logs are read at
/// their most detailed level, and everything that OpenTelemetry sends goes to a stand-in collector.
/// </summary>
public sealed partial class NoPlateInLogsTests
{
    private const string Question = "zzquestion7f3a";
    private const string AiKey = "made-up-ai-key-9c1d";

    /// <summary>The plate in every way that it can be written: MK15CLI, MK15 CLI, mk15cli, MK15%20CLI.</summary>
    [GeneratedRegex("mk15(?:%20|[ +_-])*cli", RegexOptions.IgnoreCase)]
    private static partial Regex Plate();

    private static string[] Found(string text) =>
    [
        .. Plate().Matches(text).Select(match => match.Value),
        .. new[] { Question, AiKey }.Where(marker => text.Contains(marker, StringComparison.OrdinalIgnoreCase))
    ];

    public enum Fault { TimesOut, Refuses, Answers500 }

    public enum Provider { Dvla, Dvsa, Ai }

    /// <summary>A small web server on a free port. ASP.NET Core is not used, so it adds no spans of its own.</summary>
    private sealed class StandIn : IAsyncDisposable
    {
        private readonly HttpListener _listener = new();
        private readonly CancellationTokenSource _stopped = new();

        public StandIn(Func<string, string, CancellationToken, Task<(int Status, string Body)>> answer)
        {
            Address = $"http://127.0.0.1:{FreePort()}";
            _listener.Prefixes.Add(Address + "/");
            _listener.Start();
            _ = Task.Run(async () =>
            {
                while (!_stopped.IsCancellationRequested)
                {
                    var context = await _listener.GetContextAsync();
                    _ = Task.Run(async () =>
                    {
                        using var body = new MemoryStream();
                        await context.Request.InputStream.CopyToAsync(body);
                        // Latin-1 keeps every byte, and the words inside an OTLP message stay readable.
                        var (status, reply) = await answer(
                            context.Request.Url!.AbsolutePath, Encoding.Latin1.GetString(body.ToArray()), _stopped.Token);
                        context.Response.StatusCode = status;
                        context.Response.ContentType = "application/json";
                        await context.Response.OutputStream.WriteAsync(Encoding.UTF8.GetBytes(reply));
                        context.Response.Close();
                    });
                }
            });
        }

        public string Address { get; }

        public static int FreePort()
        {
            using var socket = new TcpListener(IPAddress.Loopback, 0);
            socket.Start();
            return ((IPEndPoint)socket.LocalEndpoint).Port;
        }

        public async ValueTask DisposeAsync()
        {
            await _stopped.CancelAsync();
            _listener.Close();
        }
    }

    private sealed class LogLines : ILoggerProvider, ILogger, ISupportExternalScope
    {
        private IExternalScopeProvider _scopes = new LoggerExternalScopeProvider();
        public ConcurrentQueue<string> Lines { get; } = [];
        public ILogger CreateLogger(string categoryName) => this;
        public IDisposable BeginScope<TState>(TState state) where TState : notnull => _scopes.Push(state);
        public bool IsEnabled(LogLevel logLevel) => true;
        public void SetScopeProvider(IExternalScopeProvider scopeProvider) => _scopes = scopeProvider;

        public void Log<TState>(
            LogLevel logLevel, EventId eventId, TState state, Exception? exception,
            Func<TState, Exception?, string> formatter)
        {
            var line = new StringBuilder($"{logLevel}: {formatter(state, exception)} {exception}");
            _scopes.ForEachScope((scope, text) => text.Append(" | ").Append(scope), line);
            Lines.Enqueue(line.ToString());
        }

        public void Dispose()
        {
        }
    }

    private sealed record Sent(string Logs, string OtlpLogs, string OtlpTraces, string OtlpMetrics);

    /// <summary>Words that must have reached the collector before what it holds is searched.</summary>
    private sealed record Awaited(string[] Traces, string[] Logs, string[] Metrics);

    /// <summary>Runs the app, at the most detailed level unless told otherwise, and returns everything that it wrote.</summary>
    private static async Task<Sent> RunAsync(
        Dictionary<string, string> settings, Func<WebApplicationFactory<Program>, Task> use, Awaited awaited,
        string protocol, bool mostDetailed = true)
    {
        var logs = new LogLines();
        await using var collector = await Collector.StartAsync(protocol);

        await using (var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseEnvironment("Testing")
                .UseSetting("ConnectionStrings:kerbscope", string.Empty)
                .UseSetting("OTEL_EXPORTER_OTLP_ENDPOINT", collector.Address)
                .UseSetting("OTEL_EXPORTER_OTLP_PROTOCOL", protocol);
            foreach (var (name, value) in settings)
            {
                builder.UseSetting(name, value);
            }

            builder.ConfigureServices(services =>
            {
                // With a key this fetches DVSA's recall file, from the real site.
                foreach (var update in services.Where(service => service.ImplementationType?.Name == "RecallFileUpdates").ToList())
                {
                    services.Remove(update);
                }

                services.AddSingleton<ILoggerProvider>(logs);
                // The most detailed level. appsettings.json wins over a test's settings, so the rules are added here.
                services.PostConfigure<LoggerFilterOptions>(options =>
                {
                    foreach (var category in mostDetailed ? (string?[])[null, "Microsoft.AspNetCore"] : [])
                    {
                        options.Rules.Add(new LoggerFilterRule(null, category, LogLevel.Trace, null));
                    }
                });
            });
        }))
        {
            if (mostDetailed)
            {
                await WaitForLogCollectorAsync(factory.Services, collector);
            }

            await use(factory);
            await WaitUntilItArrivesAsync(factory.Services, collector, awaited);
        }

        return new Sent(string.Join('\n', logs.Lines), collector.All("LogsService"), collector.All("TraceService"), collector.All("MetricsService"));
    }

    // Starting Kestrel says nothing about the app's first log export. Retry only this harmless
    // marker. A later flush cannot replay a lost batch containing the provider warning.
    private static async Task WaitForLogCollectorAsync(IServiceProvider services, Collector collector)
    {
        const string marker = "test-collector-ready";
        var logger = services.GetRequiredService<ILogger<NoPlateInLogsTests>>();
        var exporter = services.GetRequiredService<LoggerProvider>();
        var waited = Stopwatch.StartNew();
        while (true)
        {
#pragma warning disable CA1848, CA1873 // A fixed test message.
            logger.LogTrace(marker);
#pragma warning restore CA1848, CA1873
            await Task.Factory.StartNew(() => exporter.ForceFlush(5000), CancellationToken.None,
                TaskCreationOptions.LongRunning, TaskScheduler.Default);
            if (collector.All("LogsService").Contains(marker, StringComparison.Ordinal))
            {
                return;
            }

            if (waited.Elapsed > TimeSpan.FromSeconds(10))
            {
                Assert.Fail("The collector did not receive the readiness log before the test requests.");
            }

            await Task.Delay(100);
        }
    }

    /// <summary>
    /// Sends what OpenTelemetry still holds, while the app runs, and waits until it is there. Stopping the app
    /// is not enough: the test host and the app's own thread both dispose it, and the one that comes second
    /// returns at once, while the first may still be sending.
    /// </summary>
    private static async Task WaitUntilItArrivesAsync(IServiceProvider services, Collector collector, Awaited awaited)
    {
        const int flushMilliseconds = 30_000;
        var limit = TimeSpan.FromSeconds(60);
        var waited = Stopwatch.StartNew();
        while (true)
        {
            // A flush blocks its thread until the collector answers, so it gets a thread of its own.
            await Task.Factory.StartNew(
                () =>
                {
                    services.GetRequiredService<TracerProvider>().ForceFlush(flushMilliseconds);
                    services.GetRequiredService<MeterProvider>().ForceFlush(flushMilliseconds);
                    services.GetRequiredService<LoggerProvider>().ForceFlush(flushMilliseconds);
                },
                CancellationToken.None, TaskCreationOptions.LongRunning, TaskScheduler.Default);

            var missing = new[] { ("TraceService", awaited.Traces), ("LogsService", awaited.Logs), ("MetricsService", awaited.Metrics) }
                .SelectMany(signal => signal.Item2
                    .Where(words => !collector.All(signal.Item1).Contains(words, StringComparison.Ordinal))
                    .Select(words => $"\"{words}\" in {signal.Item1}"))
                .ToList();
            if (missing.Count == 0)
            {
                return;
            }

            if (waited.Elapsed > limit)
            {
                Assert.Fail($"The collector did not get {string.Join(", ", missing)} within {limit.TotalSeconds} seconds.");
            }

            await Task.Delay(100);
        }
    }

    /// <summary>Takes what OpenTelemetry sends over gRPC or HTTP, and keeps the bytes. The words inside stay readable.</summary>
    private sealed class Collector : IAsyncDisposable
    {
        private readonly ConcurrentQueue<(string Path, string Body)> _received = [];
        private WebApplication _app = null!;

        public string Address => _app.Urls.Single();

        public bool ReceivedLogHeader { get; private set; }

        public string All(string service) => string.Concat(_received
            .Where(sent => sent.Path.Contains(service, StringComparison.Ordinal))
            .Select(sent => sent.Body));

        public static async Task<Collector> StartAsync(string protocol)
        {
            var collector = new Collector();
            var builder = WebApplication.CreateSlimBuilder();
            builder.Logging.ClearProviders();
            builder.WebHost.ConfigureKestrel(options =>
                options.Listen(IPAddress.Loopback, 0, listen => listen.Protocols = protocol == "grpc" ? HttpProtocols.Http2 : HttpProtocols.Http1));
            collector._app = builder.Build();
            collector._app.Run(async context =>
            {
                using var body = new MemoryStream();
                await context.Request.Body.CopyToAsync(body);
                if (context.Request.Path == "/v1/logs" && context.Request.Headers["X-Test-Log"] == "present")
                {
                    collector.ReceivedLogHeader = true;
                }

                var service = context.Request.Path.Value switch
                {
                    "/v1/logs" => "LogsService",
                    "/v1/traces" => "TraceService",
                    "/v1/metrics" => "MetricsService",
                    var path => path ?? string.Empty
                };
                collector._received.Enqueue((service, Encoding.Latin1.GetString(body.ToArray())));
                if (protocol != "grpc")
                {
                    context.Response.ContentType = "application/x-protobuf";
                    return;
                }

                // An empty reply that says all went well: https://grpc.io/docs/guides/wire/
                context.Response.ContentType = "application/grpc";
                await context.Response.Body.WriteAsync(new byte[5]);
                context.Response.AppendTrailer("grpc-status", "0");
            });
            await collector._app.StartAsync();
            return collector;
        }

        public ValueTask DisposeAsync() => _app.DisposeAsync();
    }

    private const string Vehicle = """{"registrationNumber":"MK15CLI","make":"FORD","yearOfManufacture":2015}""";
    private const string History = """{"registration":"MK15CLI","make":"FORD","model":"FOCUS","motTests":[]}""";

    /// <summary>What a failing service might send back. None of it may be written down.</summary>
    private const string Echo = $$"""{"message":"no MK15CLI, {{Question}}, {{AiKey}}"}""";

    /// <summary>Every provider answers, except the one under test.</summary>
    private static StandIn Providers(Provider failing, Fault fault) => new(async (path, _, stopped) =>
    {
        var provider = path == "/v1/messages" ? Provider.Ai
            : path.StartsWith("/vehicle-enquiry/", StringComparison.Ordinal) ? Provider.Dvla
            : Provider.Dvsa;
        if (path == "/token")
        {
            return (200, """{"access_token":"made-up-token","expires_in":3600}""");
        }

        if (provider == failing && fault == Fault.TimesOut)
        {
            await Task.Delay(Timeout.Infinite, stopped);
        }

        return provider == failing ? (500, Echo) : (200, provider == Provider.Dvla ? Vehicle : History);
    });

    private static Dictionary<string, string> Settings(string providers, Provider failing, Fault fault)
    {
        // Nothing listens here.
        var closed = $"http://127.0.0.1:{StandIn.FreePort()}";
        string Address(Provider provider) => provider == failing && fault == Fault.Refuses ? closed : providers;
        return new Dictionary<string, string>
        {
            ["DvlaVes:ProductionApiKey"] = "made-up-dvla-key",
            ["DvlaVes:ProductionBaseUrl"] = Address(Provider.Dvla),
            ["DvsaMot:ApiKey"] = "made-up-dvsa-key",
            ["DvsaMot:ClientId"] = "made-up-client",
            ["DvsaMot:ClientSecret"] = "made-up-secret",
            ["DvsaMot:BaseUrl"] = Address(Provider.Dvsa),
            ["DvsaMot:TokenUrl"] = providers + "/token",
            ["Llm:ApiKey"] = AiKey,
            ["Llm:BaseUrl"] = Address(Provider.Ai),
            ["AgentHarness:MaximumRunDurationSeconds"] = "5"
        };
    }

    /// <summary>
    /// The three services fail in the same way, each for a server of its own, all at once: a time out takes
    /// 15 seconds. Each server sends the others' spans too, which only gives the search more to read.
    /// </summary>
    [Theory]
    [InlineData(Fault.TimesOut, "grpc")]
    [InlineData(Fault.TimesOut, "http/protobuf")]
    [InlineData(Fault.Refuses, "grpc")]
    [InlineData(Fault.Refuses, "http/protobuf")]
    [InlineData(Fault.Answers500, "grpc")]
    [InlineData(Fault.Answers500, "http/protobuf")]
    public Task AFailedCall_LeavesNoPlateQuestionOrKey_InLogsOrTraces(Fault fault, string protocol) =>
        Task.WhenAll(Enum.GetValues<Provider>().Select(failing => CheckFailureAsync(failing, fault, protocol)));

    private static async Task CheckFailureAsync(Provider failing, Fault fault, string protocol)
    {
        await using var providers = Providers(failing, fault);

        // The calls are in the traces, DVSA's path without the plate, and the log names what failed.
        var providerPath = failing switch
        {
            Provider.Dvla => "/vehicle-enquiry/",
            Provider.Ai => "/v1/messages",
            _ => "/registration/{redacted}"
        };
        var named = failing switch { Provider.Dvla => "DVLA", Provider.Dvsa => "DVSA", _ => "LLM" };
        var awaited = new Awaited(["/v1/assistant/stream", providerPath], [named], [RequestMetric]);

        var sent = await RunAsync(Settings(providers.Address, failing, fault), async factory =>
        {
            using var client = factory.CreateClient();
            List<Task> requests = [client.PostAsJsonAsync("/v1/vehicles/audit", new { registrationNumber = "mk15 cli" })];
            // Without a topic the AI chooses who answers. With one, it chooses the facts.
            foreach (var path in (string[])["/v1/assistant/run", "/v1/assistant/stream"])
            {
                foreach (var topic in (string?[])[null, "History"])
                {
                    requests.Add(client.PostAsJsonAsync(
                        path,
                        new
                        {
                            message = $"Is MK15 CLI, mk15%20cli, safe? {Question}",
                            registrationNumber = "MK15 CLI",
                            topic,
                            history = new[] { new { question = $"And mk15 cli? {Question}", registrationNumber = "MK15CLI" } }
                        }));
                }
            }

            await Task.WhenAll(requests);
        }, awaited, protocol);

        AssertNothingFound(sent);
        // This server's own log says that the call failed.
        Assert.Contains(
            named,
            string.Join('\n', sent.Logs.Split('\n').Where(line => line.StartsWith("Warning", StringComparison.Ordinal))),
            StringComparison.Ordinal);
    }

    /// <summary>ASP.NET Core's own count of requests.</summary>
    private const string RequestMetric = "http.server.request.duration";

    private static void AssertNothingFound(Sent sent)
    {
        Assert.Empty(Found(sent.Logs));
        Assert.Empty(Found(sent.OtlpLogs));
        Assert.Empty(Found(sent.OtlpTraces));
        Assert.Empty(Found(sent.OtlpMetrics));
    }

    /// <summary>
    /// A caller can reach the API without the website, with a plate anywhere in the request. Logs are read at the
    /// levels that the app ships with: at a more detailed level ASP.NET Core writes every address that is asked for.
    /// </summary>
    [Theory]
    [InlineData("grpc")]
    [InlineData("http/protobuf")]
    public async Task ADirectRequest_WithAPlateAnywhere_LeavesNoneInLogsOrTraces(string protocol)
    {
        var sent = await RunAsync([], async factory =>
        {
            using var client = factory.CreateClient();
            foreach (var (method, path) in ((string, string)[])
            [
                ("GET", "/MK15CLI"),
                ("GET", "/v1/vehicles/mk15%20cli/x?reg=MK15CLI"),
                ("GET", "/v1/vehicles/sample-cars?MK15CLI"),
                ("POST", "/v1/vehicles/sample-cars"),
                ("MK15CLI", "/V1/Vehicles/Sample-Cars")
            ])
            {
                using var request = new HttpRequestMessage(new HttpMethod(method), path);
                request.Headers.Host = "MK15CLI";
                request.Headers.Add("User-Agent", "MK15CLI");
                request.Headers.Add("traceparent", "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01");
                request.Headers.Add("tracestate", "car=MK15CLI");
                await client.SendAsync(request);
            }
        },
            // The requests are in the traces: a route of ours by its name, and no other path.
            new Awaited(["/v1/vehicles/sample-cars", "/{redacted}"], ["Application started"], [RequestMetric]),
            protocol, mostDetailed: false);

        AssertNothingFound(sent);
    }

    [Fact]
    public async Task LogsWithTheirOwnAddressAndHeader_DoNotGoToTheSharedCollector()
    {
        await using var logs = await Collector.StartAsync("http/protobuf");
        var sent = await RunAsync(new Dictionary<string, string>
        {
            ["OTEL_EXPORTER_OTLP_LOGS_ENDPOINT"] = logs.Address + "/v1/logs",
            ["OTEL_EXPORTER_OTLP_LOGS_HEADERS"] = "X-Test-Log=present"
        }, async factory =>
        {
            using var client = factory.CreateClient();
            using var response = await client.GetAsync("/v1/vehicles/sample-cars");
            response.EnsureSuccessStatusCode();
        }, new Awaited(["/v1/vehicles/sample-cars"], [], [RequestMetric]), "http/protobuf", mostDetailed: false);

        Assert.Empty(sent.OtlpLogs);
        Assert.Contains("Application started", logs.All("LogsService"), StringComparison.Ordinal);
        Assert.True(logs.ReceivedLogHeader);
    }

    [Theory]
    [InlineData("grpc")]
    [InlineData("http/protobuf")]
    public async Task TheSearch_FindsAPlateQuestionAndKey_ThatArePutInOnPurpose(string protocol)
    {
        var sent = await RunAsync([], factory =>
        {
            var logger = factory.Services.GetRequiredService<ILogger<NoPlateInLogsTests>>();
            var name = factory.Services.GetRequiredService<IHostEnvironment>().ApplicationName;
            using var source = new ActivitySource(name);
            using var span = source.StartActivity();
            span?.SetTag("plate", "mk15%20cli").SetTag("question", Question).SetTag("key", AiKey);
            using (logger.BeginScope("car {Plate}", "Mk15 Cli"))
            {
#pragma warning disable CA1848, CA1873, CA2254 // A test line, written once.
                logger.LogTrace("{Question} {Key}", Question, AiKey);
#pragma warning restore CA1848, CA1873, CA2254
            }

            return Task.CompletedTask;
        }, new Awaited([Question], [Question], ["dotnet."]), protocol);

        foreach (var text in (string[])[sent.Logs, sent.OtlpLogs, sent.OtlpTraces])
        {
            Assert.Equal(3, Found(text).Distinct(StringComparer.OrdinalIgnoreCase).Count());
        }
    }
}
