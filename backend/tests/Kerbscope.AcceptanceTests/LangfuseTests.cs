using System.Collections.Concurrent;
using System.Diagnostics;
using System.Net;
using System.Text;
using System.Text.Json;
using Kerbscope.Agents.Llm;
using Kerbscope.Api;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;

namespace Kerbscope.AcceptanceTests;

/// <summary>
/// What reaches Langfuse (#267), read from the bytes that arrive at a stand-in server. Every key here is made up.
/// </summary>
public sealed class LangfuseTests
{
    private const string Question = "zzquestion81d4";
    private const string Reply = "zzreply55c0";
    private const string ErrorWords = "zzerror9ab2";
    // Not the start of a key in another test: NoPlateInLogsTests puts its own in a trace that every server here receives (#691).
    private const string AiKey = "made-up-recorded-ai-key-3e6a";
    private const string SecretKey = "made-up-langfuse-key";
    private const string ProjectId = "made-up-project";

    public enum Ai { Answers, Refuses, StopsEarly }

    private sealed class StandInAi(Ai end) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            var stopReason = end switch { Ai.Refuses => "refusal", Ai.StopsEarly => "max_tokens", _ => "end_turn" };
            var text = JsonSerializer.Serialize($$"""{"specialist":"greeting","note":"{{Reply}} {{ErrorWords}}"}""");
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(
                    "data: {\"type\":\"message_start\",\"message\":{\"usage\":{\"input_tokens\":900,\"output_tokens\":1}}}\n" +
                    $"data: {{\"type\":\"content_block_delta\",\"index\":0,\"delta\":{{\"type\":\"text_delta\",\"text\":{text}}}}}\n" +
                    $"data: {{\"type\":\"message_delta\",\"delta\":{{\"stop_reason\":\"{stopReason}\"}},\"usage\":{{\"output_tokens\":20}}}}\n" +
                    "data: {\"type\":\"message_stop\"}\n",
                    Encoding.UTF8,
                    "text/event-stream")
            });
        }
    }

    private sealed record Request(string Path, IReadOnlyDictionary<string, string> Headers, byte[] Body);

    /// <summary>Takes what is sent over HTTP. It can wait to answer, or answer with an error.</summary>
    private sealed class StandIn : IAsyncDisposable
    {
        private WebApplication _app = null!;

        public ConcurrentQueue<Request> Requests { get; } = [];

        public string Address => _app.Urls.Single();

        public int Status { get; set; } = 200;

        public TaskCompletionSource? Held { get; set; }

        public string Text => Encoding.Latin1.GetString([.. Requests.SelectMany(request => request.Body)]);

        public static async Task<StandIn> StartAsync()
        {
            var standIn = new StandIn();
            var builder = WebApplication.CreateSlimBuilder();
            builder.Logging.ClearProviders();
            builder.WebHost.UseUrls("http://127.0.0.1:0");
            standIn._app = builder.Build();
            standIn._app.Run(async context =>
            {
                using var body = new MemoryStream();
                await context.Request.Body.CopyToAsync(body);
                standIn.Requests.Enqueue(new(
                    context.Request.Path.Value!,
                    context.Request.Headers.ToDictionary(h => h.Key, h => h.Value.ToString(), StringComparer.OrdinalIgnoreCase),
                    body.ToArray()));
                if (standIn.Held is { } held)
                {
                    await held.Task.WaitAsync(context.RequestAborted);
                }

                context.Response.StatusCode = standIn.Status;
                context.Response.ContentType = "application/x-protobuf";
            });
            await standIn._app.StartAsync();
            return standIn;
        }

        public Task StopAsync() => _app.StopAsync();

        public async ValueTask DisposeAsync()
        {
            Held?.TrySetResult();
            await _app.DisposeAsync();
        }
    }

    /// <summary>The fields of one protocol buffer message: https://protobuf.dev/programming-guides/encoding/</summary>
    private static List<(int Number, byte[] Bytes)> Fields(byte[] message)
    {
        var fields = new List<(int, byte[])>();
        var at = 0;
        ulong Varint()
        {
            ulong value = 0;
            for (var shift = 0; ; shift += 7)
            {
                var next = message[at++];
                value |= (ulong)(next & 0x7f) << shift;
                if (next < 0x80)
                {
                    return value;
                }
            }
        }

        while (at < message.Length)
        {
            var key = Varint();
            var length = (int)(key & 7) switch { 0 => 0, 1 => 8, 2 => (int)Varint(), 5 => 4, _ => throw new InvalidDataException() };
            if ((key & 7) == 0)
            {
                Varint();
            }

            fields.Add(((int)(key >> 3), message[at..(at + length)]));
            at += length;
        }

        return fields;
    }

    private static IEnumerable<byte[]> All(IEnumerable<byte[]> messages, int number) =>
        messages.SelectMany(Fields).Where(field => field.Number == number).Select(field => field.Bytes);

    /// <summary>The attributes under one field number. Every value that we send is a string.</summary>
    private static Dictionary<string, string> Attributes(byte[] message, int number) => All([message], number).ToDictionary(
        pair => Encoding.UTF8.GetString(All([pair], 1).Single()),
        pair => Encoding.UTF8.GetString(All(All([pair], 2), 1).Single()));

    private static List<byte[]> ResourceSpans(StandIn langfuse) => [.. All(langfuse.Requests.Select(r => r.Body), 1)];

    private static List<byte[]> Spans(StandIn langfuse) => [.. All(All(ResourceSpans(langfuse), 2), 2)];

    private sealed class Lines : ILoggerProvider, ILogger
    {
        public ConcurrentQueue<string> Written { get; } = [];

        public string[] AboutLangfuse => [.. Written.Where(line => line.Contains("Langfuse", StringComparison.Ordinal))];

        public ILogger CreateLogger(string categoryName) => this;

        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(
            LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter) =>
            Written.Enqueue(formatter(state, exception) + exception);

        public void Dispose()
        {
        }
    }

    private static WebApplicationFactory<Program> Server(
        StandInAi ai, StandIn? langfuse, StandIn? collector = null, Lines? logs = null, string limitPounds = "1.00") =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder
                .UseSetting("Llm:ApiKey", AiKey)
                .UseSetting("Llm:BaseUrl", "http://localhost:1")
                .UseSetting("Llm:DailyLimitPounds", limitPounds)
                .UseSetting("ConnectionStrings:kerbscope", string.Empty);
            if (langfuse is not null)
            {
                builder
                    .UseSetting("Langfuse:BaseUrl", langfuse.Address)
                    .UseSetting("Langfuse:ProjectId", ProjectId)
                    .UseSetting("Langfuse:SecretKey", SecretKey);
            }

            if (collector is not null)
            {
                builder
                    .UseSetting("OTEL_EXPORTER_OTLP_ENDPOINT", collector.Address)
                    .UseSetting("OTEL_EXPORTER_OTLP_PROTOCOL", "http/protobuf");
            }

            builder.ConfigureTestServices(services =>
            {
                services.AddHttpClient<AnthropicChatClient>().ConfigurePrimaryHttpMessageHandler(() => ai);
                // A source of its own, so that the calls of another test's server are not sent here.
                if (langfuse is not null)
                {
                    services.AddSingleton(new AiCallRecords($"test-{Guid.NewGuid():N}"));
                }

                if (logs is not null)
                {
                    services.AddSingleton<ILoggerProvider>(logs);
                }
            });
        });

    private static async Task AskAsync(HttpClient client)
    {
        using var response = await client.PostAsJsonAsync(
            "/v1/assistant/run", new { message = $"{Question} MK15CLI {AiKey}", registrationNumber = "YP17 KRI" });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    private static void Flush(WebApplicationFactory<Program> server) =>
        Assert.True(server.Services.GetRequiredService<LangfuseExport>().Flush(30_000), "The records were not sent.");

    [Theory]
    [InlineData(Ai.Answers, "1.00", "answered")]
    [InlineData(Ai.Refuses, "1.00", "refused")]
    [InlineData(Ai.StopsEarly, "1.00", "stopped_early")]
    [InlineData(Ai.Answers, "0", "daily_limit")]
    public async Task ACall_ArrivesWithTheFieldsListed_AndNoTextOfTheQuestionReplyPlateOrKey(Ai end, string limit, string result)
    {
        await using var langfuse = await StandIn.StartAsync();
        await using var collector = await StandIn.StartAsync();
        var logs = new Lines();
        using var ai = new StandInAi(end);
        await using (var server = Server(ai, langfuse, collector, logs, limit))
        {
            using var client = server.CreateClient();
            await AskAsync(client);
            Flush(server);
        }

        var request = langfuse.Requests.First();
        Assert.Equal("/api/public/otel/v1/traces", request.Path);
        Assert.Equal($"Bearer {SecretKey}", request.Headers["Authorization"]);
        Assert.Equal(ProjectId, request.Headers["langfuse-project-id"]);
        Assert.Equal("4", request.Headers["x-langfuse-ingestion-version"]);
        Assert.Equal("application/x-protobuf", request.Headers["Content-Type"]);

        var resource = Assert.Single(All([ResourceSpans(langfuse)[0]], 1));
        Assert.Equal(new() { ["service.name"] = "kerbscope-api" }, Attributes(resource, 1));

        var span = Spans(langfuse)[0];
        // Ids, name, kind, start, end, attributes and flags. No parent (4), trace state (3), event, link or status.
        Assert.Empty(Fields(span).Select(field => field.Number).Except([1, 2, 5, 6, 7, 8, 9, 16]));
        Assert.Equal("choose-specialist", Encoding.UTF8.GetString(All([span], 5).Single()));
        var attributes = Attributes(span, 9);
        Assert.Equal(result, attributes["langfuse.observation.metadata.result"]);
        Assert.Equal("claude-haiku-5-5", attributes["langfuse.observation.model.name"]);
        Assert.Equal(result != "daily_limit", attributes.ContainsKey("langfuse.observation.usage_details"));

        var sent = langfuse.Text;
        var log = string.Join('\n', logs.Written);
        foreach (var secret in (string[])[Question, Reply, ErrorWords, "MK15CLI", "YP17", AiKey, SecretKey])
        {
            Assert.DoesNotContain(secret, sent, StringComparison.OrdinalIgnoreCase);
        }

        foreach (var secret in (string[])[Question, Reply, ErrorWords, "MK15CLI", AiKey, SecretKey])
        {
            Assert.DoesNotContain(secret, log, StringComparison.OrdinalIgnoreCase);
            Assert.DoesNotContain(secret, collector.Text, StringComparison.OrdinalIgnoreCase);
        }

        // Our own traces do not show that anything went to Langfuse.
        Assert.DoesNotContain("api/public/otel", collector.Text, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData(500)]
    [InlineData(401)]
    [InlineData(null)]
    public async Task LangfuseDownRefusingOrSlow_TheAnswerComesAsBefore(int? status)
    {
        await using var langfuse = await StandIn.StartAsync();
        if (status is { } code)
        {
            langfuse.Status = code;
        }
        else
        {
            langfuse.Held = new TaskCompletionSource();
        }

        using var ai = new StandInAi(Ai.Answers);
        await using var server = Server(ai, langfuse);
        using var client = server.CreateClient();
        await AskAsync(client);
        // With a slow Langfuse, the first send is still waiting when the next question comes.
        var export = server.Services.GetRequiredService<LangfuseExport>();
        var flush = Task.Run(() => export.Flush(30_000));
        var sending = Stopwatch.StartNew();
        while (langfuse.Requests.IsEmpty && sending.Elapsed < TimeSpan.FromSeconds(30))
        {
            await Task.Delay(20);
        }

        Assert.NotEmpty(langfuse.Requests);

        var waited = Stopwatch.StartNew();
        await AskAsync(client);

        // A send gives up after 10 seconds, so an answer that waited for one would take longer than this.
        Assert.True(waited.Elapsed < TimeSpan.FromSeconds(8), $"The answer took {waited.Elapsed}.");
        langfuse.Held?.TrySetResult();
        await flush;
    }

    [Fact]
    public async Task WhileLangfuseIsSlow_OnlySoManyRecordsWait_AndTheRestAreDropped()
    {
        await using var langfuse = await StandIn.StartAsync();
        langfuse.Held = new TaskCompletionSource();
        using var ai = new StandInAi(Ai.Answers);
        await using var server = Server(ai, langfuse);
        using var client = server.CreateClient();
        var records = server.Services.GetRequiredService<AiCallRecords>();
        var call = new AiCall(
            AiStep.ChooseFacts, "claude-haiku-5-5", 1, 1, 0m, 0m, DateTimeOffset.UtcNow, TimeSpan.Zero, AiResult.Answered);

        var waited = Stopwatch.StartNew();
        for (var i = 0; i < 5_000; i++)
        {
            records.Record(call);
        }

        Assert.True(waited.Elapsed < TimeSpan.FromSeconds(8), $"Writing took {waited.Elapsed}.");
        langfuse.Held.SetResult();
        Flush(server);

        // At most the 256 that can wait, and the one batch of 64 that is on its way.
        Assert.InRange(Spans(langfuse).Count, 1, 320);
    }

    [Fact]
    public async Task OurOwnCollectorsSettings_DoNotGoToLangfuse_AndAStopDoesNotWaitForASlowOne()
    {
        await using var langfuse = await StandIn.StartAsync();
        langfuse.Held = new TaskCompletionSource();
        using var records = new AiCallRecords($"test-{Guid.NewGuid():N}");
        var before = (string[])["OTEL_EXPORTER_OTLP_HEADERS", "OTEL_RESOURCE_ATTRIBUTES"];
        var kept = before.Select(Environment.GetEnvironmentVariable).ToArray();
        LangfuseExport export;
        try
        {
            Environment.SetEnvironmentVariable(before[0], "x-otlp-api-key=made-up-collector-key");
            Environment.SetEnvironmentVariable(before[1], "host.name=made-up-host");
            export = new LangfuseExport(
                records.SourceName, new Uri(langfuse.Address + "/api/public/otel/v1/traces"), ProjectId, SecretKey, NullLogger.Instance);
        }
        finally
        {
            Environment.SetEnvironmentVariable(before[0], kept[0]);
            Environment.SetEnvironmentVariable(before[1], kept[1]);
        }

        records.Record(new AiCall(
            AiStep.ChooseFacts, "claude-haiku-5-5", 1, 1, 0m, 0m, DateTimeOffset.UtcNow, TimeSpan.Zero, AiResult.Answered));
        var waited = Stopwatch.StartNew();
        export.Dispose();

        // It gives up after 5 seconds. The send itself would wait for 10.
        Assert.True(waited.Elapsed < TimeSpan.FromSeconds(9), $"The stop took {waited.Elapsed}.");
        var request = Assert.Single(langfuse.Requests);
        Assert.False(request.Headers.ContainsKey("x-otlp-api-key"));
        Assert.DoesNotContain("made-up-host", langfuse.Text, StringComparison.Ordinal);
    }

    private static AiCall MadeUpCall() => new(
        AiStep.ChooseFacts, "claude-haiku-5-5", 1, 1, 0m, 0m, DateTimeOffset.UtcNow, TimeSpan.Zero, AiResult.Answered);

    [Fact]
    public async Task AWrongKey_IsSaidOnce_AndSoIsTheFirstSendThatWorksAgain()
    {
        await using var langfuse = await StandIn.StartAsync();
        langfuse.Status = 401;
        var logs = new Lines();
        using var ai = new StandInAi(Ai.Answers);
        await using var server = Server(ai, langfuse, logs: logs);
        using var client = server.CreateClient();
        var records = server.Services.GetRequiredService<AiCallRecords>();
        void Send()
        {
            records.Record(MadeUpCall());
            server.Services.GetRequiredService<LangfuseExport>().Flush(30_000);
        }

        Send();
        Send();
        var warning = Assert.Single(logs.AboutLangfuse);
        Assert.Contains("401", warning, StringComparison.Ordinal);

        langfuse.Status = 200;
        Send();
        Send();

        Assert.Equal(2, logs.AboutLangfuse.Length);
        Assert.Contains("again", logs.AboutLangfuse[1], StringComparison.Ordinal);
        Assert.Equal(4, langfuse.Requests.Count);
        var written = string.Join('\n', logs.AboutLangfuse);
        Assert.DoesNotContain(SecretKey, written, StringComparison.Ordinal);
        Assert.DoesNotContain(langfuse.Address, written, StringComparison.Ordinal);
    }

    [Fact]
    public async Task ALangfuseThatCannotBeReached_IsSaidByTheKindOfErrorOnly()
    {
        await using var langfuse = await StandIn.StartAsync();
        var address = langfuse.Address;
        var logs = new Lines();
        using var ai = new StandInAi(Ai.Answers);
        await using var server = Server(ai, langfuse, logs: logs);
        using var client = server.CreateClient();
        // Nothing listens at the address now.
        await langfuse.StopAsync();

        server.Services.GetRequiredService<AiCallRecords>().Record(MadeUpCall());
        server.Services.GetRequiredService<LangfuseExport>().Flush(30_000);

        var warning = Assert.Single(logs.AboutLangfuse);
        Assert.Contains(nameof(HttpRequestException), warning, StringComparison.Ordinal);
        Assert.DoesNotContain(new Uri(address).Authority, warning, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData("", "", "")]
    [InlineData("https://cloud.langfuse.com", "", "")]
    [InlineData("", ProjectId, "")]
    [InlineData("https://cloud.langfuse.com", ProjectId, "  ")]
    public async Task WithNoKey_ItIsOff_WhateverTheOtherSettingsSay(string address, string project, string key)
    {
        await using var server = new WebApplicationFactory<Program>().WithWebHostBuilder(builder => builder
            .UseSetting("Langfuse:BaseUrl", address)
            .UseSetting("Langfuse:ProjectId", project)
            .UseSetting("Langfuse:SecretKey", key));
        using var client = server.CreateClient();

        Assert.Null(server.Services.GetService<LangfuseExport>());
    }

    [Fact]
    public async Task WithNoSettings_ThereIsNoSender_AndNoRecord()
    {
        using var ai = new StandInAi(Ai.Answers);
        await using var server = Server(ai, langfuse: null);
        using var client = server.CreateClient();

        await AskAsync(client);

        Assert.Null(server.Services.GetService<LangfuseExport>());
        Assert.Null(server.Services.GetService<AiCallRecords>());
    }

    [Theory]
    [InlineData("", "", SecretKey)]
    [InlineData("https://example.invalid", "", SecretKey)]
    [InlineData("", ProjectId, SecretKey)]
    [InlineData("http://example.invalid", ProjectId, SecretKey)]
    [InlineData("not an address", ProjectId, SecretKey)]
    [InlineData("https://example.invalid/api/public/otel", ProjectId, SecretKey)]
    [InlineData("https://example.invalid?region=eu", ProjectId, SecretKey)]
    [InlineData("https://example.invalid#eu", ProjectId, SecretKey)]
    [InlineData("https://someone@example.invalid", ProjectId, SecretKey)]
    [InlineData("https://example.invalid", ProjectId, "made-up two words")]
    public async Task SomeOfTheSettings_OrWrongOnes_StopTheStart_WithoutPrintingAValue(string address, string project, string key)
    {
        await using var server = new WebApplicationFactory<Program>().WithWebHostBuilder(builder => builder
            .UseSetting("Langfuse:BaseUrl", address)
            .UseSetting("Langfuse:ProjectId", project)
            .UseSetting("Langfuse:SecretKey", key));

        var error = Assert.Throws<InvalidOperationException>(() => server.CreateClient());

        Assert.Contains("Langfuse__", error.Message, StringComparison.Ordinal);
        foreach (var value in ((string[])[address, project, key]).Where(value => value.Length > 0))
        {
            Assert.DoesNotContain(value, error.Message, StringComparison.Ordinal);
        }
    }
}
