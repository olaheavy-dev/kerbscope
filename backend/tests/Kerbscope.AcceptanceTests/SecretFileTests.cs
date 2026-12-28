using System.Collections.Concurrent;
using System.Net;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace Kerbscope.AcceptanceTests;

/// <summary>Keys can come from files, as Docker and Kubernetes give secrets (#273). Every value here is made up.</summary>
public sealed class SecretFileTests : IDisposable
{
    private const string Marker = "made-up-marker-7f3a";

    private readonly string _folder = Directory.CreateTempSubdirectory("kerbscope-secrets-").FullName;

    public void Dispose() => Directory.Delete(_folder, recursive: true);

    private void Secret(string name, string content) => File.WriteAllText(Path.Combine(_folder, name), content);

    private static WebApplicationFactory<Program> Server(string folder, Action<IWebHostBuilder>? configure = null) =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseSetting("SecretsDirectory", folder)
                .UseSetting("ConnectionStrings:kerbscope", string.Empty);
            configure?.Invoke(builder);
        });

    private static async Task<bool> AiIsSetUpAsync(WebApplicationFactory<Program> server)
    {
        using var client = server.CreateClient();
        var harness = await client.GetFromJsonAsync<JsonElement>("/v1/assistant/harness");
        return harness.GetProperty("llmConfigured").GetBoolean();
    }

    [Theory]
    [InlineData(Marker)]
    [InlineData(Marker + "\n")]
    public async Task AKeyIsReadFromAFile_WithoutItsLastLineBreak(string content)
    {
        Secret("Llm__ApiKey", content);
        await using var server = Server(_folder);

        Assert.True(await AiIsSetUpAsync(server));
        Assert.Equal(Marker, server.Services.GetRequiredService<IConfiguration>()["Llm:ApiKey"]);
    }

    [Fact]
    public async Task AFileWinsOverTheEnvironment()
    {
        // A name that no other test reads, because the environment is shared by the whole test run.
        const string name = "KerbscopeSecretTest__Value";
        Environment.SetEnvironmentVariable(name, "from-the-environment");
        try
        {
            Secret(name, "from-the-file");
            await using var server = Server(_folder);
            using var client = server.CreateClient();

            Assert.Equal("from-the-file", server.Services.GetRequiredService<IConfiguration>()["KerbscopeSecretTest:Value"]);
        }
        finally
        {
            Environment.SetEnvironmentVariable(name, null);
        }
    }

    [Fact]
    public async Task AnEmptyFileCountsAsNoKey_EvenWhenAnotherSettingHasOne()
    {
        Secret("Llm__ApiKey", "");
        await using var server = Server(_folder, builder => builder.UseSetting("Llm:ApiKey", "test-value"));

        Assert.False(await AiIsSetUpAsync(server));
    }

    [Fact]
    public async Task HiddenFiles_IgnoredFiles_AndFoldersAreSkipped()
    {
        Secret(".KerbscopeSecretTest__Hidden", Marker);
        Secret("ignore.KerbscopeSecretTest__Ignored", Marker);
        Directory.CreateDirectory(Path.Combine(_folder, "KerbscopeSecretTest__Folder"));
        await using var server = Server(_folder);
        using var client = server.CreateClient();

        var settings = server.Services.GetRequiredService<IConfiguration>().AsEnumerable();

        Assert.DoesNotContain(settings, setting => setting.Value == Marker);
    }

    [Fact]
    public async Task WithNoFolder_TheServerStillStarts()
    {
        await using var server = Server(Path.Combine(_folder, "not-there"));
        using var client = server.CreateClient();

        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/health/live")).StatusCode);
    }

    [Fact]
    public async Task WithAFolderThatCannotBeRead_TheServerDoesNotStart()
    {
        // Windows has no such modes, and root reads every folder.
        if (OperatingSystem.IsWindows() || Environment.IsPrivilegedProcess) return;

        File.SetUnixFileMode(_folder, UnixFileMode.None);
        try
        {
            await using var server = Server(_folder);

            Assert.Throws<UnauthorizedAccessException>(() => server.CreateClient());
        }
        finally
        {
            File.SetUnixFileMode(_folder, UnixFileMode.UserRead | UnixFileMode.UserWrite | UnixFileMode.UserExecute);
        }
    }

    /// <summary>Stands in for DVLA, DVSA and the AI. A service that fails says the keys back, which is the worst case.</summary>
    private sealed class Providers(string failing) : HttpMessageHandler
    {
        public ConcurrentQueue<string> Sent { get; } = [];

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            var path = request.RequestUri!.AbsolutePath;
            var service = path.Contains("vehicle-enquiry", StringComparison.Ordinal) ? "dvla"
                : request.RequestUri.Host == "dvsa.test" ? "dvsa"
                : request.RequestUri.Host == "ai.test" ? "ai"
                : "other";
            var sent = $"{request.Headers} {(request.Content is null ? "" : await request.Content.ReadAsStringAsync(cancellationToken))}";
            Sent.Enqueue($"{service}: {sent}");

            if (service == failing || service is "other")
            {
                return Json(HttpStatusCode.Unauthorized, JsonSerializer.Serialize(new { message = sent }));
            }

            return path.EndsWith("/token", StringComparison.Ordinal)
                ? Json(HttpStatusCode.OK, """{"access_token":"made-up-token","expires_in":3600,"token_type":"Bearer"}""")
                : service == "dvla"
                    ? Json(HttpStatusCode.OK, """{"registrationNumber":"AA19AAA","make":"FORD"}""")
                    : Json(HttpStatusCode.NotFound, "{}");
        }

        private static HttpResponseMessage Json(HttpStatusCode status, string body) =>
            new(status) { Content = new StringContent(body, Encoding.UTF8, "application/json") };
    }

    private sealed class LogLines : ILoggerProvider, ILogger
    {
        public ConcurrentQueue<string> Lines { get; } = [];
        public ILogger CreateLogger(string categoryName) => this;
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull
        {
            Lines.Enqueue($"Scope: {state}");
            return null;
        }

        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(
            LogLevel logLevel, EventId eventId, TState state, Exception? exception,
            Func<TState, Exception?, string> formatter) =>
            Lines.Enqueue($"{logLevel}: {formatter(state, exception)} {exception}");

        public void Dispose()
        {
        }
    }

    [Theory]
    [InlineData("dvla", "\n")]
    [InlineData("dvsa", "\n")]
    [InlineData("ai", "\n")]
    // A file with Windows line breaks. On Linux the key keeps a stray \r, so a call with it may never be sent,
    // and the error about it must not show the key.
    [InlineData("dvsa", "\r\n")]
    [InlineData("ai", "\r\n")]
    public async Task AKeyFromAFile_IsInNoLogAndNoReply_AfterACallFails(string failing, string lineBreak)
    {
        string[] keys = ["DvlaVes__ProductionApiKey", "DvsaMot__ApiKey", "DvsaMot__ClientId", "DvsaMot__ClientSecret", "Llm__ApiKey"];
        foreach (var name in keys)
        {
            Secret(name, $"{Marker}-{name}{lineBreak}");
        }

        using var providers = new Providers(failing);
        var logs = new LogLines();
        await using var server = Server(_folder, builder => builder
            .UseSetting("DvlaVes:Environment", "production")
            .UseSetting("DvlaVes:ProductionBaseUrl", "http://dvla.test")
            .UseSetting("DvsaMot:BaseUrl", "http://dvsa.test")
            .UseSetting("DvsaMot:TokenUrl", "http://dvsa.test/token")
            .UseSetting("Llm:BaseUrl", "http://ai.test")
            .ConfigureLogging(logging => logging.SetMinimumLevel(LogLevel.Trace))
            .ConfigureServices(services => services
                .AddSingleton<ILoggerProvider>(logs)
                .ConfigureHttpClientDefaults(http => http.ConfigurePrimaryHttpMessageHandler(() => providers))));
        using var client = server.CreateClient();

        var replies = new StringBuilder();
        var car = new { registrationNumber = "AA19AAA" };
        var question = new { message = "Is this car safe?", registrationNumber = "AA19AAA" };
        foreach (var (path, body) in new (string, object)[]
                 {
                     ("/v1/vehicles/audit", car), ("/v1/assistant/run", question), ("/v1/assistant/stream", question)
                 })
        {
            using var reply = await client.PostAsJsonAsync(path, body);
            replies.Append(reply.Headers).Append(await reply.Content.ReadAsStringAsync());
        }

        // The failing service was called with the key, so the checks below mean something.
        if (lineBreak == Environment.NewLine)
        {
            Assert.Contains(providers.Sent, sent => sent.StartsWith(failing, StringComparison.Ordinal) && sent.Contains(Marker, StringComparison.Ordinal));
        }

        Assert.NotEmpty(logs.Lines);
        Assert.DoesNotContain(logs.Lines, line => line.Contains(Marker, StringComparison.Ordinal));
        Assert.DoesNotContain(Marker, replies.ToString(), StringComparison.Ordinal);
    }
}
