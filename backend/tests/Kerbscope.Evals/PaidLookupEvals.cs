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
    /// <summary>
    /// The limits together are what the owner approved, before VAT: £1.50, with 10p for the look that came first.
    /// That look cost £0.0478. Another one has 5p for each, because one call of Terra sets 1.5p aside, and needs a new yes.
    /// Each limit is above what the first run suggests, with room for the calls that are under way: Terra needs 61p to 76p, and 9p for those.
    /// </summary>
    private const decimal LookPounds = 0.05m;
    private const decimal SharedPounds = 0.08m;

    /// <summary>
    /// A few older questions (#283) for each way and model, with what the AI replied. Look at these before the run below: the
    /// first run was spent on an agent whose good replies our own check refused. They are not held back, and give no score.
    /// </summary>
    [PaidFact("evals-look-paid")]
    public async Task ALookAtRealReplies()
    {
        using var clients = new Clients();
        output.WriteLine(await LookAsync(clients.Claude, clients.Llm, [.. clients.Entrants.Select(entrant => entrant with { LimitPounds = LookPounds })]));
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

    [PaidFact("evals-lookup-paid")]
    public async Task TheAgent_AndOneCallWithThreeModels()
    {
        using var clients = new Clients();
        var conversations = LookupRun.Load();

        var run = await LookupRun.AskAsync(clients.Claude, clients.Llm, clients.Entrants, conversations, SharedPounds);

        var verdict = LookupRun.Judge(conversations, clients.Entrants, run);
        output.WriteLine(string.Join('\n', verdict.Report));
        Assert.True(verdict.Failure is null, verdict.Failure);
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

        public IReadOnlyList<LookupEntrant> Entrants =>
        [
            new("Today", ChooseFactsWith.Steps, Claude, Llm, 0m),
            new("Agent, Claude Haiku 5.5", ChooseFactsWith.Agent, _withTools, Llm, 0.16m),
            new("All guides, Claude Haiku 5.5", ChooseFactsWith.AllGuides, Claude, Llm, 0.10m),
            OpenAi("gpt-6-luna", 0.12m),
            OpenAi("gpt-6.1-terra", 0.94m)
        ];

        private LookupEntrant OpenAi(string model, decimal limitPounds) =>
            new($"All guides, {model}", ChooseFactsWith.AllGuides, new OpenAiForTheTrial(_openAiKey, model, _forOpenAi), new LlmOptions { Model = model }, limitPounds);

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
