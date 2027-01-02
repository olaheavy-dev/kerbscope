using Kerbscope.Agents.Harness;
using Kerbscope.Agents.Llm;
using Microsoft.Extensions.AI;
using Xunit.Abstractions;

namespace Kerbscope.Evals;

/// <summary>
/// The search by meaning finds a few guides, and one call chooses among them, with three models, beside today's path (#674).
/// The earlier runs are in docs/evals/2027-01-02-choosing-facts.md. Needs the owner's approval of its price.
/// </summary>
public sealed class PaidLookupEvals(ITestOutputHelper output)
{
    /// <summary>
    /// The limits together: 50p before VAT, which is what the owner was told. Each one is above what the last run suggests, with
    /// room for the calls that are under way. A look has 5p for each, because one call of Terra sets more than 1p aside.
    /// </summary>
    private const decimal LookPounds = 0.05m;
    private const decimal SharedPounds = 0.05m;

    /// <summary>
    /// A few older questions (#283) for each way and model, with what the AI replied. Look at these before the run below: the
    /// first run was spent on an agent whose good replies our own check refused. They are not held back, and give no score.
    /// </summary>
    [PaidFact("evals-look-paid")]
    public async Task ALookAtRealReplies()
    {
        using var clients = new Clients();
        // First, because no model can reach the mark for a danger when the search misses one.
        output.WriteLine($"The search did not find what the answer must show, with \"!\" for a danger: {string.Join(", ", await LookupRun.MissedBySearchAsync(clients.Search, LookupRun.Load()))}");
        output.WriteLine(clients.Search.Report);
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
    public async Task TheSearchFirst_ThenOneCallWithThreeModels()
    {
        using var clients = new Clients();
        var conversations = LookupRun.Load();

        var run = await LookupRun.AskAsync(clients.Claude, clients.Llm, clients.Entrants, conversations, SharedPounds, parallel: 3);

        var verdict = LookupRun.Judge(conversations, clients.Entrants, run);
        output.WriteLine(string.Join('\n', verdict.Report));
        output.WriteLine(clients.Search.Report);
        Assert.True(verdict.Failure is null, verdict.Failure);
    }

    private sealed class Clients : IDisposable
    {
        private readonly HttpClient _forClaude;
        private readonly HttpClient _forOpenAi = new();
        private readonly IEmbeddingGenerator<string, Embedding<float>> _embeddings;
        private readonly string _openAiKey = Environment.GetEnvironmentVariable("OPENAI_API_KEY")?.Trim() ?? string.Empty;

        public Clients()
        {
            Assert.True(Llm.IsAnthropicConfigured && _openAiKey.Length > 0, "Set Llm__ApiKey and OPENAI_API_KEY in the shell first.");
            _forClaude = new() { BaseAddress = new Uri(Llm.BaseUrl) };
            Claude = new(_forClaude, Llm);
            _embeddings = new EmbeddingOptions { ApiKey = _openAiKey }.Connect(_forOpenAi);
            Search = new(_embeddings);
        }

        public LlmOptions Llm { get; } = new() { ApiKey = Environment.GetEnvironmentVariable("Llm__ApiKey") ?? string.Empty };

        public AnthropicChatClient Claude { get; }

        /// <summary>A question costs less than £0.00001, so neither the limits nor the printed cost count it.</summary>
        public MeaningInMemory Search { get; }

        public IReadOnlyList<LookupEntrant> Entrants =>
        [
            new("Today", ChooseFactsWith.Steps, Claude, Llm, 0m),
            new("Claude Haiku 5.5", ChooseFactsWith.FoundGuides, Claude, Llm, 0.06m, Search),
            OpenAi("gpt-6-luna", 0.045m),
            OpenAi("gpt-6.1-terra", 0.345m)
        ];

        private LookupEntrant OpenAi(string model, decimal limitPounds) =>
            new(model, ChooseFactsWith.FoundGuides, new OpenAiForTheTrial(_openAiKey, model, _forOpenAi), new LlmOptions { Model = model }, limitPounds, Search);

        public void Dispose()
        {
            _embeddings.Dispose();
            Claude.Dispose();
            _forClaude.Dispose();
            _forOpenAi.Dispose();
        }
    }
}
