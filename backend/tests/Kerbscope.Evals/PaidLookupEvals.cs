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
    /// The limits together: 68p before VAT, the rest of the £1.50 that the owner approved for testing these models. Each one is above
    /// what the practice suggests, with room for the calls that are under way.
    /// </summary>
    private const decimal PracticePounds = 0.05m;
    private const decimal SharedPounds = 0.05m;

    /// <summary>
    /// The practice questions, once each, with what every AI replied to those that went wrong. They are for tuning. The
    /// questions of the run below are held back: nobody reads them, or changes a way after reading which of them went wrong.
    /// </summary>
    [PaidFact("evals-practice-paid")]
    public async Task Practice()
    {
        using var clients = new Clients();
        output.WriteLine(await PracticeAsync(clients.Claude, clients.Llm, [.. clients.ForPractice], LookupRun.Load("practice.json")));
        output.WriteLine(clients.Search.Report);
    }

    internal static async Task<string> PracticeAsync(
        IChatClient claude, LlmOptions llm, IReadOnlyList<LookupEntrant> entrants, IReadOnlyList<LookupConversation> conversations)
    {
        var run = await LookupRun.AskAsync(claude, llm, entrants, conversations, PracticePounds, repeats: 1);

        var verdict = LookupRun.Judge(conversations, entrants, run);
        return string.Join('\n', (IEnumerable<string>)
        [
            .. verdict.Report,
            verdict.Failure ?? string.Empty,
            .. run.Replies.Where(reply => reply.Entrant != "Today" && reply.CouldFind && (reply.Missing.Count + reply.Wrong.Count > 0 || reply.Fallback is not null)).Select(reply =>
                $"{reply.At} {reply.Entrant}: \"{LookupRun.MessageAt(conversations, reply.At).Says}\" missing [{string.Join(", ", reply.Missing)}], not found [{string.Join(", ", reply.NotFound)}], wrong [{string.Join(", ", reply.Wrong)}]. {reply.Fallback} Replies: {reply.Written}")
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
            new("Claude Haiku 5.5", ChooseFactsWith.FoundGuides, Claude, Llm, 0.065m, Search),
            OpenAi("gpt-6-luna", 0.055m),
            OpenAi("gpt-6.1-terra", 0.51m)
        ];

        /// <summary>Small models only, with two amounts of thinking.</summary>
        public IEnumerable<LookupEntrant> ForPractice =>
        [
            Entrants[0],
            Entrants[1],
            OpenAi("gpt-6-luna", 0.05m),
            OpenAi("gpt-6-luna", 0.05m, ReasoningEffort.Medium)
        ];

        private LookupEntrant OpenAi(string model, decimal limitPounds, ReasoningEffort effort = ReasoningEffort.Low) =>
            new($"{model}, {effort}", ChooseFactsWith.FoundGuides, new OpenAiForTheTrial(_openAiKey, model, _forOpenAi, effort), new LlmOptions { Model = model }, limitPounds, Search);

        public void Dispose()
        {
            _embeddings.Dispose();
            Claude.Dispose();
            _forClaude.Dispose();
            _forOpenAi.Dispose();
        }
    }
}
