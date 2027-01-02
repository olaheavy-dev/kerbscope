using Kerbscope.Agents.Harness;
using Kerbscope.Agents.Llm;
using Microsoft.Extensions.AI;
using Xunit.Abstractions;

namespace Kerbscope.Evals;

/// <summary>
/// One call that reads every guide, with three models, and the agent with tools, beside today's path (#674). The first run is in
/// docs/evals/2027-01-02-choosing-facts.md. Needs the owner's approval of its price.
/// </summary>
public sealed class PaidLookupEvals(ITestOutputHelper output)
{
    /// <summary>What the owner approved for all of it, before VAT: £1.50, with the look first.</summary>
    private const decimal LookPounds = 0.10m;
    private const decimal SmallModelsPounds = 0.45m;
    private const decimal TerraPounds = 0.95m;

    private const string Terra = "gpt-6.1-terra";

    /// <summary>
    /// A few older questions (#283) for each way and model, with what the AI replied. Look at these before the run below: the
    /// first run was spent on an agent whose good replies our own check refused. They are not held back, and give no score.
    /// </summary>
    [PaidFact("evals-look-paid")]
    public async Task ALookAtRealReplies()
    {
        using var clients = new Clients();
        output.WriteLine(await LookAsync(clients.Claude, clients.Llm, [clients.Today, clients.Agent, clients.AllGuides, clients.OpenAi("gpt-6-luna"), clients.OpenAi(Terra)]));
    }

    internal static async Task<string> LookAsync(IChatClient claude, LlmOptions llm, IReadOnlyList<LookupEntrant> entrants)
    {
        var older = ConversationRun.Load().Take(2).Select(conversation => new LookupConversation(conversation.Name, [.. conversation.Messages.Select(
            message => new LookupMessage(message.Says, 0, [], [], message.Topic is "off-topic" or "greeting" ? "off_topic" : "answered", false, message.Car))])).ToList();

        var run = await LookupRun.AskAsync(claude, llm, entrants, older, LookPounds, repeats: 1);

        return string.Join('\n', (IEnumerable<string>)
        [
            FormattableString.Invariant($"{run.Calls} calls, {run.ServiceErrors} errors from the service, £{run.SpentPounds:0.0000} before VAT. {string.Join(' ', run.Failures)}"),
            .. run.Replies.Where(reply => reply.CouldFind).Select(reply => FormattableString.Invariant(
                $"{reply.At} {reply.Entrant}, {reply.Time.TotalSeconds:0.0} s, shows [{string.Join(", ", reply.Shown)}]. {reply.Fallback} Last reply: {reply.LastReply}"))
        ]);
    }

    /// <summary>Two runs, because one that reaches its limit has no score: Terra costs most, and must not take the others with it.</summary>
    [PaidFact("evals-lookup-paid")]
    public async Task TheAgent_AndOneCallWithThreeModels()
    {
        using var clients = new Clients();
        var conversations = LookupRun.Load();
        List<string> failures = [];
        foreach (var (entrants, limit) in ((IReadOnlyList<LookupEntrant>, decimal)[])
            [([clients.Today, clients.Agent, clients.AllGuides, clients.OpenAi("gpt-6-luna")], SmallModelsPounds), ([clients.Today, clients.OpenAi(Terra)], TerraPounds)])
        {
            var run = await LookupRun.AskAsync(clients.Claude, clients.Llm, entrants, conversations, limit);
            var verdict = LookupRun.Judge(conversations, entrants, run);
            output.WriteLine(string.Join('\n', verdict.Report));
            failures.AddRange(verdict.Failure is { } failure ? [failure] : []);
        }

        Assert.True(failures.Count == 0, string.Join('\n', failures));
    }

    private sealed class Clients : IDisposable
    {
        private readonly HttpClient _forClaude;
        private readonly HttpClient _forTools = new() { Timeout = Timeout.InfiniteTimeSpan };
        private readonly HttpClient _forOpenAi = new();
        private readonly AnthropicToolClient _withTools;
        private readonly string _openAiKey = Environment.GetEnvironmentVariable("OPENAI_API_KEY")?.Trim() ?? string.Empty;

        public Clients()
        {
            Assert.True(Llm.IsAnthropicConfigured && _openAiKey.Length > 0, "Set Llm__ApiKey and OPENAI_API_KEY in the shell first.");
            _forClaude = new() { BaseAddress = new Uri(Llm.BaseUrl) };
            Claude = new(_forClaude, Llm);
            _withTools = new(_forTools, Llm);
        }

        public LlmOptions Llm { get; } = new() { ApiKey = Environment.GetEnvironmentVariable("Llm__ApiKey") ?? string.Empty };

        public AnthropicChatClient Claude { get; }

        public LookupEntrant Today => new("Today", ChooseFactsWith.Steps, Claude, Llm);

        public LookupEntrant Agent => new("Agent, Claude Haiku 5.5", ChooseFactsWith.Agent, _withTools, Llm);

        public LookupEntrant AllGuides => new("All guides, Claude Haiku 5.5", ChooseFactsWith.AllGuides, Claude, Llm);

        public LookupEntrant OpenAi(string model) =>
            new($"All guides, {model}", ChooseFactsWith.AllGuides, new OpenAiForTheTrial(_openAiKey, model, _forOpenAi), new LlmOptions { Model = model });

        public void Dispose()
        {
            _withTools.Dispose();
            Claude.Dispose();
            _forClaude.Dispose();
            _forTools.Dispose();
            _forOpenAi.Dispose();
        }
    }
}
