using System.Collections.Concurrent;
using System.Diagnostics;
using System.Net;
using System.Runtime.CompilerServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.RegularExpressions;
using Kerbscope.Agents.Llm;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace Kerbscope.AcceptanceTests;

/// <summary>
/// Everything that goes to the AI provider and everything that comes back to the page, for each kind of question (#487).
/// Run ids, times and durations are made alike, spaces at the end of a line are cut, the "traceparent" header is left
/// out, and the instructions are kept as their length and SHA-256. The rest is compared letter by letter. The files in <c>Recordings</c> were written by the code from before Microsoft Agent Framework, so a
/// test that fails here found a difference that a person or a bill could see. The AI is a stand-in, so nothing is paid.
/// </summary>
/// <remarks>
/// To write the files again, after a change that is meant to be seen: <c>KERBSCOPE_RECORD=1 dotnet test --filter
/// AiRecordingTests</c>, then read the difference. A recording run always fails, so it cannot pass a check.
/// </remarks>
public sealed partial class AiRecordingTests
{
    private const string Mot = "mot-history-analyst";
    private const string Quote = "mechanic-quote-auditor";
    private const string Rights = "consumer-rights-specialist";
    private const string Letter = "advocate-letter-drafter";
    private const string Car = "YP17 KRI";

    private static readonly JsonSerializerOptions Readable = new() { Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping };

    /// <param name="Replies">What the AI service does with each call, in order.</param>
    /// <param name="Settings">Settings that differ from an ordinary server with an AI key.</param>
    /// <param name="LeaveAfter">The person closes the page when these words have arrived and the AI has its last call.</param>
    private sealed record Scenario(
        object Question,
        Reply[]? Replies = null,
        (string Name, string Value)[]? Settings = null,
        string? LeaveAfter = null,
        string Path = "/v1/assistant/stream");

    private sealed record Reply(string Body, HttpStatusCode Status = HttpStatusCode.OK, bool IsSlow = false);

    /// <summary>A whole reply, in two pieces, as the real service sends it.</summary>
    private static Reply Says(string text, string stop = "end_turn")
    {
        var half = text.Length / 2;
        return new(Start + Piece(text[..half]) + Piece(text[half..]) + Sse(new { type = "message_delta", delta = new { stop_reason = stop }, usage = new { output_tokens = 20 } }) +
            Sse(new { type = "message_stop" }));
    }

    private static Reply Chooses(string specialist) => Says($$"""{"specialist":"{{specialist}}"}""");

    private static Reply Follows(string number, string specialist) => Says($$"""{"follows":"{{number}}","specialist":"{{specialist}}"}""");

    private static Reply Facts(params string[] ids) => Says(JsonSerializer.Serialize(new { facts = ids }));

    private static readonly string Start =
        Sse(new { type = "message_start", message = new { usage = new { input_tokens = 900, output_tokens = 1 } } });

    private static string Piece(string text) =>
        Sse(new { type = "content_block_delta", index = 0, delta = new { type = "text_delta", text } });

    private static string Sse(object data) => $"data: {JsonSerializer.Serialize(data)}\n\n";

    /// <summary>The reply starts and never ends.</summary>
    private static readonly Reply Slow = new(Start + Piece("{"), IsSlow: true);

    private static readonly Reply ErrorInTheReply =
        new(Start + Sse(new { type = "error", error = new { type = "overloaded_error", message = "zzprovider words" } }));

    private static object Asks(string message, string? car = null, string? topic = null, object[]? history = null) =>
        new { message, registrationNumber = car, topic, history };

    private static object Bought(string seller, string payment, bool dealerLetter = false, string message = "Can I get my money back?") => new
    {
        message,
        registrationNumber = Car,
        dealerLetter,
        craInput = new { purchaseDate = "2090-06-10", faultReportedDate = "2090-06-20", sellerType = seller, paymentMethod = payment, cashPriceGbp = 6_500m }
    };

    private static readonly object[] AboutBrakes =
    [
        new { question = "What did it say about the brakes on YP17 KRI?", topic = "History", factIds = (string[])["mot.defects"], registrationNumber = Car }
    ];

    private static readonly object[] AboutACode =
    [
        new { question = "What does P0420 mean?", topic = "History", factIds = (string[])["obd.code"], registrationNumber = Car }
    ];

    /// <summary>The AI gets nine tenths of it, in real time, so a busy computer has one second for the rest.</summary>
    private static readonly (string, string)[] TenSeconds = [("AgentHarness:MaximumRunDurationSeconds", "10")];

    private static readonly Dictionary<string, Scenario> Scenarios = new(StringComparer.Ordinal)
    {
        // Each specialist.
        ["history-of-a-car"] = new(Asks("Is this car safe?", Car), [Chooses(Mot), Facts("mot.defects", "vehicle.mileage")]),
        ["history-fault-codes"] = new(Asks("What do P0420 and P0171 mean for YP17KRI?", Car), [Chooses(Mot), Facts("obd.code")]),
        ["history-one-fact-only"] = new(Asks("Is a worn brake disc a fail?"), [Chooses(Mot)]),
        ["history-from-our-guides"] = new(Asks("Is a worn brake disc a fail?", Car), [Chooses(Mot), Facts("source.1")]),
        ["history-place-is-no-plate"] = new(Asks("I live in SK14, but is this car safe?", Car), [Chooses(Mot), Facts("mot.latest")]),
        ["history-model-is-no-plate"] = new(Asks("Is the ZS, 2019 a safe car?", Car), [Chooses(Mot), Facts("mot.latest")]),
        ["history-recall"] = new(new { message = "Is there a recall?", registrationNumber = "WN16 VDI", recallQuestion = true }, [Chooses(Mot), Facts("mot.latest")]),
        ["history-car-not-found"] = new(Asks("Is this car safe?", "ZZ99 ZZI"), [Chooses(Mot)]),
        ["quote-without-items"] = new(Asks("Is £400 fair for brake discs?", Car), [Chooses(Quote)]),
        ["quote-with-items"] = new(
            new
            {
                message = "Is a worn brake disc worth this price?",
                registrationNumber = Car,
                quoteItems = new[] { new { description = "Front brake discs", exVatAmountGbp = 180.50m, matchesMotDefect = true }, new { description = "Air filter", exVatAmountGbp = 25m, matchesMotDefect = false } }
            },
            [Facts("quote.totals")]),
        ["rights-with-details"] = new(Bought("Dealer", "CreditCard"), [Chooses(Rights), Facts("rights.lender", "rights.window")]),
        ["rights-without-details"] = new(Asks("Can I get my money back?", Car), [Chooses(Rights)]),
        ["rights-private-seller"] = new(Bought("Private", "Cash"), [Chooses(Rights)]),
        ["rights-seller-unclear"] = new(Asks("I bought it privately, what can I do?", Car), [Chooses(Rights)]),
        ["letter-typed"] = new(Asks("Write a letter to the garage for me", Car), [Chooses(Letter)]),
        ["letter-button"] = new(Bought("Dealer", "HpFinance", dealerLetter: true, "Draft a complaint letter")),

        // No specialist.
        ["off-topic"] = new(Asks("Best pizza in Leeds?"), [Chooses("off-topic")]),
        ["greeting"] = new(Asks("hello"), [Chooses("greeting")]),
        ["topic-button"] = new(Asks("Is this car safe?", Car, topic: "History"), [Facts("mot.latest")]),

        // A question that comes later in a chat.
        ["follow-up-linked"] = new(Asks("is that dangerous?", Car, history: AboutBrakes), [Follows("1", Mot), Facts("mot.defects")]),
        ["follow-up-new-subject"] = new(Asks("what about the mileage?", Car, history: AboutBrakes), [Follows("none", Mot), Facts("vehicle.mileage")]),
        ["follow-up-about-another-car"] = new(Asks("is that dangerous?", "LD21 VWI", history: AboutBrakes), [Chooses(Mot), Facts("mot.latest")]),
        ["follow-up-no-car-open"] = new(
            Asks("is that serious?", history: [new { question = "What does P0420 mean?", topic = "History", factIds = (string[])["obd.code"] }]),
            [Follows("1", Mot)]),
        ["follow-up-finds-nothing-alone"] = new(Asks("is it an easy fix?", Car, history: AboutACode), [Follows("1", Mot), Facts("obd.code")]),
        ["follow-up-finds-a-guide-alone"] = new(Asks("is that dangerous?", Car, history: AboutACode), [Follows("1", Mot), Facts("mot.latest")]),
        ["follow-up-linked-by-mistake"] = new(Asks("what about the mileage?", Car, history: AboutACode), [Follows("1", Mot), Facts("vehicle.mileage")]),
        ["follow-up-in-a-row"] = new(
            Asks("is it an easy fix?", Car, history: [.. AboutACode, new { question = "is that serious?", topic = "History", factIds = (string[])["obd.code"], registrationNumber = Car }]),
            [Follows("2", Mot), Facts("mot.latest")]),
        ["follow-up-in-a-row-with-its-start"] = new(
            Asks("is it an easy fix?", Car, history:
            [
                .. AboutACode,
                new { question = "is that serious?", topic = "History", factIds = (string[])["obd.code"], registrationNumber = Car, goesOnFrom = 1 }
            ]),
            [Follows("2", Mot), Facts("obd.code")]),
        ["follow-up-unclear"] = new(Asks("and the other thing?", Car, history: AboutBrakes), [Follows("none", "unclear")]),
        ["follow-up-off-topic"] = new(Asks("and in York?", history: [new { question = "Best pizza in Leeds?" }]), [Follows("1", "off-topic")]),
        ["unclear-is-not-for-a-first-question"] = new(Asks("and the other thing?", Car), [Chooses("unclear")]),

        // Refused before the AI.
        ["asks-us-to-send"] = new(Asks("Send this email to the dealer", Car)),
        ["too-many-earlier-questions"] = new(Asks("is it?", Car, history: [.. Enumerable.Repeat(new { question = "Is it safe?" }, 4)])),
        ["questions-switched-off"] = new(Asks("Is this car safe?", Car), Settings: [("AgentHarness:Enabled", "false")]),
        ["one-specialist-only"] = new(Asks("Is this car safe?", Car), [Facts("mot.latest")], [("MultiAgent:Enabled", "false")]),

        // No AI, or no more of it.
        ["ai-off"] = new(Asks("Is this car safe?", Car), Settings: [("Llm:ApiKey", "")]),
        ["ai-off-topic-button"] = new(Asks("Is this car safe?", Car, topic: "History"), Settings: [("Llm:ApiKey", "")]),
        ["daily-limit"] = new(Asks("Is this car safe?", Car), Settings: [("Llm:DailyLimitPounds", "0")]),
        ["daily-limit-topic-button"] = new(Asks("Is this car safe?", Car, topic: "History"), Settings: [("Llm:DailyLimitPounds", "0")]),
        ["visitor-limit"] = new(Asks("Is this car safe?", Car), Settings: [("VisitorLimits:AiQuestionsPerDay", "0")]),

        // An AI that is slow, fails or says something that we cannot use.
        ["slow-to-choose"] = new(Asks("Is this car safe?", Car), [Slow]),
        ["slow-to-pick-facts"] = new(Asks("Is this car safe?", Car), [Chooses(Mot), Slow], TenSeconds),
        ["fails-to-choose"] = new(Asks("Is this car safe?", Car), [new("zzprovider words", HttpStatusCode.BadRequest)]),
        ["fails-to-pick-facts"] = new(Asks("Is this car safe?", Car), [Chooses(Mot), new("zzprovider words", HttpStatusCode.BadRequest)]),
        // Our HTTP client asks again after these, with a wait that differs each time. Nothing else may.
        ["fails-once-with-the-facts"] = new(Asks("Is this car safe?", Car), [Chooses(Mot), new("zzprovider words", HttpStatusCode.ServiceUnavailable), Facts("mot.latest")]),
        ["error-in-the-choice"] = new(Asks("Is this car safe?", Car), [ErrorInTheReply]),
        ["error-in-the-facts"] = new(Asks("Is this car safe?", Car), [Chooses(Mot), ErrorInTheReply]),
        ["choice-is-not-json"] = new(Asks("Is this car safe?", Car), [Says("the first one")]),
        ["choice-is-not-known"] = new(Asks("Is this car safe?", Car), [Chooses("zz-someone")]),
        ["choice-ends-too-soon"] = new(Asks("Is this car safe?", Car), [new(Start + Piece("{"))]),
        ["facts-refused"] = new(Asks("Is this car safe?", Car), [Chooses(Mot), Says("no", stop: "refusal")]),
        ["facts-cut-short"] = new(Asks("Is this car safe?", Car), [Chooses(Mot), Says("{", stop: "max_tokens")]),
        ["facts-empty-reply"] = new(Asks("Is this car safe?", Car), [Chooses(Mot), Says("")]),
        ["facts-not-in-this-answer"] = new(Asks("Is this car safe?", Car), [Chooses(Mot), Facts("obd.code")]),

        // The person closes the page.
        ["leaves-while-choosing"] = new(Asks("Is this car safe?", Car), [Slow], LeaveAfter: ""),
        ["leaves-while-picking-facts"] = new(Asks("Is this car safe?", Car), [Chooses(Mot), Slow], LeaveAfter: "\"toolName\":\"search_uk_knowledge\""),

        // The other model for facts, and the way in that sends one reply and no stream.
        ["older-fact-model"] = new(Asks("Is this car safe?", Car), [Chooses(Mot), Facts("mot.latest")], [("Llm:Model", "claude-haiku-4-5-20251001")]),
        ["one-reply"] = new(Asks("Is this car safe?", Car), [Chooses(Mot), Facts("mot.latest")], Path: "/v1/assistant/run"),
        ["one-reply-off-topic"] = new(Asks("Best pizza in Leeds?"), [Chooses("off-topic")], Path: "/v1/assistant/run")
    };

    public static TheoryData<string> Names() => [.. Scenarios.Keys];

    [Theory]
    [MemberData(nameof(Names))]
    public async Task TheAiAndThePageGetWhatTheyGotBefore(string name)
    {
        var now = await RecordAsync(Scenarios[name]);

        var file = Path.Combine(Folder(), name + ".txt");
        if (Environment.GetEnvironmentVariable("KERBSCOPE_RECORD") == "1")
        {
            await File.WriteAllTextAsync(file, now);
            Assert.Fail($"Wrote {file}. Run the test again without KERBSCOPE_RECORD.");
        }

        Assert.Equal(await File.ReadAllTextAsync(file), now);
    }

    /// <summary>Every file has its question, so a renamed one leaves nothing behind.</summary>
    [Fact]
    public void EveryRecordingIsUsed() =>
        Assert.Equal(Scenarios.Keys.Order(StringComparer.Ordinal), Directory.GetFiles(Folder()).Select(Path.GetFileNameWithoutExtension).Order(StringComparer.Ordinal));

    /// <summary>Questions at the same time share the server's objects, and must not share an answer.</summary>
    [Fact]
    public async Task ManyQuestionsAtOnce_EachGetsItsOwnAnswer()
    {
        const int each = 10;
        using var ai = new StandInAi(sent => sent.Contains("Facts:", StringComparison.Ordinal)
            ? Facts("mot.latest")
            : Chooses(sent.Contains("pizza", StringComparison.Ordinal) ? "off-topic" : sent.Contains("money", StringComparison.Ordinal) ? Rights : Mot));
        await using var server = Server(ai, new Lines(), [("VisitorLimits:AtOnce", "100"), ("VisitorLimits:Burst", "100")]);
        using var client = server.CreateClient();

        var statuses = await Task.WhenAll(Enumerable.Range(0, each).SelectMany(_ => new[]
        {
            AskAsync(Asks("Is this car safe?", Car), Car),
            AskAsync(Asks("Is this car safe?", "LD21 VWI"), "LD21 VWI"),
            AskAsync(Asks("Best pizza in Leeds?"), null),
            AskAsync(Asks("Can I get my money back?"), null)
        }));

        Assert.Equal(2 * each, statuses.Count(status => status == "Completed"));
        Assert.Equal(each, statuses.Count(status => status == "OffTopic"));
        Assert.Equal(each, statuses.Count(status => status == "EvidenceUnavailable"));
        Assert.Equal(6 * each, ai.Sent.Count);

        async Task<string?> AskAsync(object question, string? car)
        {
            using var response = await client.PostAsJsonAsync("/v1/assistant/run", question);
            var answer = await response.Content.ReadFromJsonAsync<JsonElement>();
            if (car is not null)
            {
                Assert.Equal(car, answer.GetProperty("card").GetProperty("car").GetProperty("registrationNumber").GetString());
            }

            return answer.GetProperty("status").GetString();
        }
    }

    /// <summary>
    /// The framework can write each question to a trace or a log, and a setting of the server can turn that on. So its
    /// tracing and its logging must not be there at all, whatever the settings are. Its spans have tags that start with
    /// "gen_ai", also when they hold no words.
    /// </summary>
    [Theory]
    [InlineData(HttpStatusCode.OK)]
    [InlineData(HttpStatusCode.BadRequest)]
    public async Task TheFrameworkWritesNoTraceAndNoLog(HttpStatusCode status)
    {
        using var ai = new StandInAi(sent => sent.Contains("Facts:", StringComparison.Ordinal)
            ? Facts("mot.latest") with { Status = status }
            : Chooses(Mot));
        var logs = new Lines(everything: true);
        using var traces = new RequestTraces();
        await using var server = Server(ai, logs, []).WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
            // The rules in appsettings.json hide the most detailed lines.
            services.PostConfigure<LoggerFilterOptions>(options =>
            {
                options.Rules.Clear();
                options.MinLevel = LogLevel.Trace;
            })));
        using var client = server.CreateClient();
        client.DefaultRequestHeaders.Add("traceparent", traces.Header);

        using var response = await client.PostAsJsonAsync("/v1/assistant/run", Asks("zzquestion about YP17 KRI", Car));

        Assert.Equal(2, ai.Sent.Count);
        var written = (await traces.OfAsync(1)).Concat(logs.All).ToList();
        // Shows that the most detailed lines are read.
        Assert.Contains(written, line => line.StartsWith("Microsoft.AspNetCore.Routing", StringComparison.Ordinal));
        string[] never = ["gen_ai", "Microsoft.Agents", "Microsoft.Extensions.AI", "zzquestion", "YP17", "54,120 miles"];
        Assert.All(written, line => Assert.DoesNotContain(never, words => line.Contains(words, StringComparison.OrdinalIgnoreCase)));
    }

    private static async Task<string> RecordAsync(Scenario scenario)
    {
        var replies = new Queue<Reply>(scenario.Replies ?? []);
        using var ai = new StandInAi(_ => replies.Dequeue());
        var logs = new Lines();
        // A name of its own, because a listener hears every test that runs at the same time.
        using var records = new AiCallRecords($"test-{Guid.NewGuid()}");
        var calls = new Lines();
        using var listener = new ActivityListener
        {
            ShouldListenTo = source => source.Name == records.SourceName,
            Sample = (ref _) => ActivitySamplingResult.AllDataAndRecorded,
            ActivityStopped = call => calls.All.Enqueue(string.Join(", ", call.TagObjects.Select(tag => $"{tag.Key["langfuse.observation.".Length..]}={tag.Value}").Prepend(call.DisplayName)))
        };
        ActivitySource.AddActivityListener(listener);
        using var traces = new RequestTraces();

        string page;
        await using (var server = Server(ai, logs, scenario.Settings ?? [], records))
        {
            using var client = server.CreateClient();
            client.DefaultRequestHeaders.Add("traceparent", traces.Header);
            page = await OpenAsync(client, ai, scenario);
            // After the person has left, the server still has to notice, and to write down what it did.
            await traces.OfAsync(1);
        }

        Assert.Empty(replies);
        var ids = new Dictionary<string, string>(StringComparer.Ordinal);
        var text = string.Join("\n",
        [
            $"== The question, to {scenario.Path}", JsonSerializer.Serialize(scenario.Question, Readable),
            .. ai.Sent.Index().Select(sent => $"\n== AI call {sent.Index + 1}\n{sent.Item}"),
            "\n== What the page gets", page.Trim(),
            "\n== The records of the AI calls", .. calls.All,
            "\n== Our log", .. logs.All
        ]);
        // The seal is new in every run. SavedConversationTests checks it, and that the AI never gets it.
        text = SaveSeal().Replace(text, string.Empty);
        text = Id().Replace(text, id => ids.TryGetValue(id.Value, out var known) ? known : ids[id.Value] = $"id-{ids.Count + 1}");
        text = Milliseconds().Replace(Moment().Replace(text, "\"$1\":\"time\""), "# ms");
        return string.Join("\n", text.Split('\n').Select(line => line.TrimEnd())).Trim() + "\n";
    }

    private static async Task<string> OpenAsync(HttpClient client, StandInAi ai, Scenario scenario)
    {
        using var left = new CancellationTokenSource();
        using var request = new HttpRequestMessage(HttpMethod.Post, scenario.Path) { Content = JsonContent.Create(scenario.Question) };
        var page = new StringBuilder();
        try
        {
            var asking = client.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, left.Token);
            if (scenario.LeaveAfter == "")
            {
                await ai.IsWaiting.WaitAsync(TimeSpan.FromSeconds(20));
                await left.CancelAsync();
            }

            using var response = await asking;
            page.AppendLine(((int)response.StatusCode).ToString(System.Globalization.CultureInfo.InvariantCulture));
            await using var stream = await response.Content.ReadAsStreamAsync(left.Token);
            using var reader = new StreamReader(stream, Encoding.UTF8);
            while (await reader.ReadLineAsync(left.Token) is { } line)
            {
                page.AppendLine(line);
                if (scenario.LeaveAfter is { Length: > 0 } words && line.Contains(words, StringComparison.Ordinal))
                {
                    await ai.IsWaiting.WaitAsync(TimeSpan.FromSeconds(20));
                    await left.CancelAsync();
                }
            }
        }
        catch (Exception error) when (left.IsCancellationRequested && error is OperationCanceledException or IOException)
        {
            // Nothing had come before the first call. The test server may still give a status, to nobody.
            page = scenario.LeaveAfter == "" ? new StringBuilder() : page;
            page.AppendLine("(the person left)");
        }

        return page.ToString();
    }

    private static WebApplicationFactory<Program> Server(
        StandInAi ai, Lines logs, (string Name, string Value)[] settings, AiCallRecords? records = null) =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder
                .UseSetting("Llm:ApiKey", "test-value")
                .UseSetting("Llm:BaseUrl", "http://localhost:1")
                .UseSetting("ConnectionStrings:kerbscope", string.Empty);
            foreach (var (name, value) in settings)
            {
                builder.UseSetting(name, value);
            }

            builder.ConfigureTestServices(services =>
            {
                services.AddHttpClient<AnthropicChatClient>().ConfigurePrimaryHttpMessageHandler(() => ai);
                services.AddSingleton<TimeProvider>(new LaterClock());
                services.AddSingleton<ILoggerProvider>(logs);
                if (records is not null)
                {
                    services.AddSingleton(records);
                }
            });
        });

    private static string Folder([CallerFilePath] string here = "") => Path.Combine(Path.GetDirectoryName(here)!, "Recordings");

    [GeneratedRegex("[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")]
    private static partial Regex Id();

    [GeneratedRegex("\"(occurredAt|executedAt)\":\"[^\"]+\"")]
    private static partial Regex Moment();

    [GeneratedRegex(",\"saveSeal\":\\{.*?\"seal\":\"[^\"]*\"\\}")]
    private static partial Regex SaveSeal();

    [GeneratedRegex("[0-9]+ ms")]
    private static partial Regex Milliseconds();

    /// <summary>
    /// Always the same day, so the sample cars and the rights checks always say the same. It is a late one, because the
    /// card compares an MOT's last day with the computer's own clock, and would change when that day passed.
    /// </summary>
    private sealed class LaterClock : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => new(2090, 6, 30, 12, 0, 0, TimeSpan.Zero);
    }

    /// <summary>The AI service. It keeps what it gets: the address, the headers and the body.</summary>
    private sealed class StandInAi(Func<string, Reply> answer) : HttpMessageHandler
    {
        private readonly TaskCompletionSource _waiting = new(TaskCreationOptions.RunContinuationsAsynchronously);

        public ConcurrentQueue<string> Sent { get; } = [];

        /// <summary>Done when a slow reply has begun.</summary>
        public Task IsWaiting => _waiting.Task;

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            var body = await request.Content!.ReadAsStringAsync(cancellationToken);
            var headers = request.Headers.Concat(request.Content.Headers)
                // OpenTelemetry's own, with an id that is new each time.
                .Where(header => header.Key is not "traceparent")
                .Select(header => $"{header.Key}: {string.Join(", ", header.Value)}");
            Sent.Enqueue(string.Join("\n", [$"{request.Method} {request.RequestUri}", .. headers, Short(body)]));

            var reply = answer(body);
            var stream = new MemoryStream(Encoding.UTF8.GetBytes(reply.Body));
            return new HttpResponseMessage(reply.Status)
            {
                Content = new StreamContent(reply.IsSlow ? new Endless(stream, _waiting) : stream)
            };
        }

        /// <summary>
        /// The instructions are thousands of characters and the same in most calls, so a recording holds their SHA-256.
        /// Every other byte stays, in its order.
        /// </summary>
        private static string Short(string body)
        {
            var system = JsonElement.Parse(body).GetProperty("system").GetRawText();
            var hash = Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(system)));
            return body.Replace(system, $"\"{system.Length} characters, sha256 {hash}\"", StringComparison.Ordinal);
        }
    }

    /// <summary>Gives what it has, and then nothing until the reader stops waiting.</summary>
    private sealed class Endless(MemoryStream first, TaskCompletionSource waiting) : Stream
    {
        public override async ValueTask<int> ReadAsync(Memory<byte> buffer, CancellationToken cancellationToken = default)
        {
            var read = await first.ReadAsync(buffer, cancellationToken);
            if (read == 0)
            {
                waiting.TrySetResult();
                await Task.Delay(Timeout.Infinite, cancellationToken);
            }

            return read;
        }

        public override bool CanRead => true;
        public override bool CanSeek => false;
        public override bool CanWrite => false;
        public override long Length => throw new NotSupportedException();
        public override long Position { get => throw new NotSupportedException(); set => throw new NotSupportedException(); }
        public override void Flush() => throw new NotSupportedException();
        public override int Read(byte[] buffer, int offset, int count) => throw new NotSupportedException();
        public override long Seek(long offset, SeekOrigin origin) => throw new NotSupportedException();
        public override void SetLength(long value) => throw new NotSupportedException();
        public override void Write(byte[] buffer, int offset, int count) => throw new NotSupportedException();
    }

    /// <summary>What our own code logged, or what everything did, with who wrote it.</summary>
    private sealed class Lines(bool everything = false, string category = "", ConcurrentQueue<string>? all = null) : ILoggerProvider, ILogger
    {
        public ConcurrentQueue<string> All { get; } = all ?? [];
        public ILogger CreateLogger(string categoryName) =>
            everything ? new Lines(true, categoryName + " ", All)
                : categoryName.StartsWith("Kerbscope.Agents", StringComparison.Ordinal)
                ? this
                : Microsoft.Extensions.Logging.Abstractions.NullLogger.Instance;
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(LogLevel logLevel) => everything || logLevel >= LogLevel.Information;

        public void Log<TState>(
            LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter)
        {
            if (IsEnabled(logLevel))
            {
                All.Enqueue($"{category}{logLevel}: {formatter(state, exception)}{exception}");
            }
        }

        public void Dispose()
        {
        }
    }
}
