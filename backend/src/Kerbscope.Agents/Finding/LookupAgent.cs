using Kerbscope.Agents.Llm;
using Kerbscope.MCP;
using Microsoft.Extensions.AI;
using Microsoft.Extensions.Logging;

namespace Kerbscope.Agents.Finding;

/// <summary>
/// One agent that looks things up with two tools, reads what it got, and can look again (#674), as in Microsoft's guide:
/// https://learn.microsoft.com/azure/architecture/ai-ml/guide/rag/rag-agentic
/// </summary>
/// <param name="ai">It must send tools, as <see cref="AnthropicToolClient"/> does, and count each call.</param>
internal sealed class LookupAgent(IChatClient ai, UkVehicleDataMcpTools data, LlmOptions llm, ILogger<LookupAgent>? logger = null)
    : FactFinder(data, llm, logger)
{
    public const int MostToolCalls = 4;

    /// <summary>A search that takes longer than this is broken.</summary>
    private static readonly TimeSpan MostToolTime = TimeSpan.FromSeconds(3);

    public const string Instructions = SharedInstructions +
        "\nThe user message has the earlier questions, the checked facts that we have already, and the question. Look up what else " +
        "you need with the tools. Write search words that name the subject, also when the question does not. If the results are " +
        "about something else, search once more with other words, and then decide. You have 4 lookups in all, and the person is " +
        "waiting, so ask for lookups that do not depend on each other at the same time. Look up nothing that you have already.";

    private protected override Task<string> BeforeTheQuestionAsync(
        FindingQuestion question, FoundFacts found, IReadOnlyDictionary<string, int> earlierCodes, CancellationToken person, CancellationToken ct) =>
        // A long question reaches the AI cut, and the code can stand in the rest of it.
        Task.FromResult(earlierCodes.Count == 0 ? string.Empty : $"Fault codes in the earlier questions: {string.Join(", ", earlierCodes.Keys)}\n");

    private protected override async Task<(string Json, string? ModelId)> AskAsync(
        FindingQuestion question, FoundFacts found, IReadOnlyDictionary<string, int> earlierCodes, string prompt, CancellationToken person, CancellationToken ct)
    {
        var tools = new LookupTools(Data, question, found, async (code, stop) =>
            earlierCodes.TryGetValue(code.Trim().ToUpperInvariant(), out var number) ? await LookUpAsync(code, number, found, stop) : null);
        var options = Options(AiStep.LookUp, Instructions, person);
        options.Tools = tools.All;
        // Our own client reads this from a property, and the package reads it from here.
        options.Reasoning = new() { Effort = ReasoningEffort.Low };

        var calls = 0;
        var loop = new FunctionInvokingChatClient(new NoMoreTools(ai, () => calls >= MostToolCalls))
        {
            // Above the most that our own count allows. On its last round the framework takes the tools out of the request, and
            // the AI service can refuse that.
            MaximumIterationsPerRequest = MostToolCalls + 2,
            // A broken lookup ends this, and today's path answers.
            MaximumConsecutiveErrorsPerRequest = 0,
            FunctionInvoker = async (context, stop) =>
            {
                if (++calls > MostToolCalls)
                {
                    return "limit reached";
                }

                using var limit = CancellationTokenSource.CreateLinkedTokenSource(stop);
                limit.CancelAfter(MostToolTime);
                return await context.Function.InvokeAsync(context.Arguments, limit.Token);
            }
        };

        var reply = await AiAgent.Create(loop, "lookup-agent", options).RunAsync(prompt, cancellationToken: ct);
        // The AI can write a few words before it uses a tool, so only its last message is the answer.
        return (reply.Messages.LastOrDefault(message => message.Role == ChatRole.Assistant)?.Text ?? string.Empty,
            (reply.RawRepresentation as ChatResponse)?.ModelId);
    }

    /// <summary>After the last lookup, the AI must answer. The list of tools stays as it was.</summary>
    private sealed class NoMoreTools(IChatClient inner, Func<bool> isOver) : DelegatingChatClient(inner)
    {
        public override Task<ChatResponse> GetResponseAsync(
            IEnumerable<ChatMessage> messages, ChatOptions? options = null, CancellationToken cancellationToken = default) =>
            base.GetResponseAsync(messages, With(options), cancellationToken);

        public override IAsyncEnumerable<ChatResponseUpdate> GetStreamingResponseAsync(
            IEnumerable<ChatMessage> messages, ChatOptions? options = null, CancellationToken cancellationToken = default) =>
            base.GetStreamingResponseAsync(messages, With(options), cancellationToken);

        private ChatOptions? With(ChatOptions? options)
        {
            if (!isOver() || options is null)
            {
                return options;
            }

            var last = options.Clone();
            last.ToolMode = ChatToolMode.None;
            return last;
        }
    }
}
