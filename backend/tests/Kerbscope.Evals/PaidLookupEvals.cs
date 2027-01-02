using Kerbscope.Agents.Harness;
using Kerbscope.Agents.Llm;
using Microsoft.Extensions.AI;
using Xunit.Abstractions;

namespace Kerbscope.Evals;

/// <summary>
/// The search by meaning finds a few guides, and one call chooses among them, beside today's path (#674).
/// The earlier runs are in docs/evals/2027-01-02-choosing-facts.md. Needs the owner's approval of its price.
/// </summary>
public sealed class PaidLookupEvals(ITestOutputHelper output)
{
    /// <summary>The limits of the exam together: 11.5p before VAT, inside the 12p that the owner approved on 2 January 2027.</summary>
    private const decimal SharedPounds = 0.05m;
    private const decimal LunaPounds = 0.065m;
    /// <summary>Practice, twice each: 12p together, before VAT.</summary>
    private const decimal PracticePounds = 0.035m;
    private const decimal PracticeLunaPounds = 0.085m;
    private const int PracticeRepeats = 2;

    /// <summary>For the questions called off topic: 8p together, before VAT.</summary>
    private const decimal OffTopicFirstStepPounds = 0.02m;
    private const decimal OffTopicPounds = 0.06m;

    /// <summary>For the questions about a danger, which are more: 15p together, before VAT.</summary>
    private const decimal DangerSharedPounds = 0.04m;
    private const decimal DangerLunaPounds = 0.11m;

    /// <summary>
    /// The practice questions, with what every AI replied to those that went wrong. They are for tuning. The
    /// questions of the runs below are held back: nobody who changes a way reads them.
    /// </summary>
    [PaidFact("evals-practice-paid")]
    public async Task Practice()
    {
        using var clients = new Clients();
        output.WriteLine(await PracticeAsync(clients.Claude, clients.Llm, [clients.Entrants[0], clients.Entrants[1] with { LimitPounds = PracticeLunaPounds }], LookupRun.Load("practice.json")));
        output.WriteLine(clients.Search.Report);
    }

    internal static async Task<string> PracticeAsync(
        IChatClient claude, LlmOptions llm, IReadOnlyList<LookupEntrant> entrants, IReadOnlyList<LookupConversation> conversations)
    {
        var run = await LookupRun.AskAsync(claude, llm, entrants, conversations, PracticePounds, PracticeRepeats, parallel: 3);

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
    public async Task TheSearchFirst_ThenOneCallWithLuna()
    {
        using var clients = new Clients();
        var conversations = LookupRun.Load();

        var run = await LookupRun.AskAsync(clients.Claude, clients.Llm, clients.Entrants, conversations, SharedPounds, parallel: 3);

        var verdict = LookupRun.Judge(conversations, clients.Entrants, run);
        output.WriteLine(string.Join('\n', verdict.Report));
        output.WriteLine(clients.Search.Report);
        Assert.True(verdict.Failure is null, verdict.Failure);
    }

    /// <summary>The last check before visitors (#675). It is held back too: nobody reads its questions.</summary>
    [PaidFact("evals-danger-paid")]
    public async Task NewQuestionsAboutADanger()
    {
        using var clients = new Clients();
        var conversations = DangerRun.Load();
        IReadOnlyList<LookupEntrant> entrants = [clients.Entrants[0], clients.Entrants[1] with { LimitPounds = DangerLunaPounds }];

        var run = await LookupRun.AskAsync(clients.Claude, clients.Llm, entrants, conversations, DangerSharedPounds, parallel: 3);

        var verdict = DangerRun.Judge(conversations, entrants, run);
        output.WriteLine(string.Join('\n', verdict.Report));
        output.WriteLine(clients.Search.Report);
        Assert.True(verdict.Failure is null, verdict.Failure);
    }

    /// <summary>Later questions that the first step calls off topic (#715). They are practice questions, so the report has them.</summary>
    [PaidFact("evals-off-topic-paid")]
    public async Task FollowUpsCalledOffTopic()
    {
        using var clients = new Clients();
        var luna = clients.Entrants[1];
        var questions = OffTopicRun.Load();

        var run = await OffTopicRun.AskAsync(questions, (clients.Claude, clients.Llm, OffTopicFirstStepPounds), (luna.Ai, luna.Llm, OffTopicPounds), luna.Search);

        var verdict = OffTopicRun.Judge(questions, run);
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

        /// <summary>Only the model that the last run favours. That run also had Claude Haiku 5.5 and GPT-6.1 Terra.</summary>
        public IReadOnlyList<LookupEntrant> Entrants => [new("Today", ChooseFactsWith.Steps, Claude, Llm, 0m), OpenAi("gpt-6-luna", LunaPounds)];

        private LookupEntrant OpenAi(string model, decimal limitPounds, ReasoningEffort effort = ReasoningEffort.Low) =>
            new($"{model}, {effort}", ChooseFactsWith.FoundGuides, new OpenAiChatClient(_openAiKey, model, _forOpenAi, effort), new LlmOptions { Model = model }, limitPounds, Search);

        public void Dispose()
        {
            _embeddings.Dispose();
            Claude.Dispose();
            _forClaude.Dispose();
            _forOpenAi.Dispose();
        }
    }
}
