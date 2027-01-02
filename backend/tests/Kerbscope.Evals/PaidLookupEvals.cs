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
    /// <summary>The most that one run may cost, before VAT.</summary>
    private const decimal LimitPounds = 1.50m;

    internal static IReadOnlyList<LookupEntrant> Entrants(IChatClient claude, IChatClient withTools, Func<string, IChatClient> openAi, LlmOptions llm) =>
    [
        new("Today", ChooseFactsWith.Steps, claude, llm),
        new("Agent, Claude Haiku 5.5", ChooseFactsWith.Agent, withTools, llm),
        new("All guides, Claude Haiku 5.5", ChooseFactsWith.AllGuides, claude, llm),
        .. ((string[])["gpt-6-luna", "gpt-6.1-terra"]).Select(
            model => new LookupEntrant($"All guides, {model}", ChooseFactsWith.AllGuides, openAi(model), new LlmOptions { Model = model }))
    ];

    /// <summary>
    /// Why the agent with tools falls back to today's path. In the first run it did so for 88 of 189 answers, and nobody could say
    /// why. These older questions (#283) are not held back, so this prints what the AI replied. It gives no score.
    /// </summary>
    [PaidFact("evals-agent-paid")]
    public async Task WhyTheAgentFallsBack()
    {
        var llm = new LlmOptions { ApiKey = Environment.GetEnvironmentVariable("Llm__ApiKey") ?? string.Empty };
        Assert.True(llm.IsAnthropicConfigured, "Set Llm__ApiKey in the shell first.");
        using var http = new HttpClient { BaseAddress = new Uri(llm.BaseUrl) };
        using var claude = new AnthropicChatClient(http, llm);
        using var forTools = new HttpClient { Timeout = Timeout.InfiniteTimeSpan };
        using var withTools = new AnthropicToolClient(forTools, llm);

        output.WriteLine(await WhyAsync(claude, withTools, llm));
    }

    internal static async Task<string> WhyAsync(IChatClient claude, IChatClient withTools, LlmOptions llm)
    {
        var older = ConversationRun.Load().Select(conversation => new LookupConversation(conversation.Name, [.. conversation.Messages.Select(
            message => new LookupMessage(message.Says, 0, [], [], message.Topic is "off-topic" or "greeting" ? "off_topic" : "answered", false, message.Car))])).ToList();
        LookupEntrant[] entrants = [new("Today", ChooseFactsWith.Steps, claude, llm), new("Agent", ChooseFactsWith.Agent, withTools, llm)];

        var run = await LookupRun.AskAsync(claude, llm, entrants, older, limitPounds: 0.10m, repeats: 1);

        var agent = run.Replies.Where(reply => reply.Entrant == "Agent" && reply.CouldFind).ToList();
        return string.Join('\n', (IEnumerable<string>)
        [
            FormattableString.Invariant($"{run.Calls} calls, {run.ServiceErrors} errors from the service, £{run.SpentPounds:0.0000} before VAT. {string.Join(' ', run.Failures)}"),
            $"The agent was asked {agent.Count} times and fell back {agent.Count(reply => reply.Fallback is not null)} times.",
            .. agent.Where(reply => reply.Fallback is not null).Select(reply => $"{reply.At}, {reply.Calls} calls, {reply.Time.TotalSeconds:0.0} s: {reply.Fallback} Last reply: {reply.LastReply}")
        ]);
    }

    [PaidFact("evals-lookup-paid")]
    public async Task TheAgent_AndOneCallWithThreeModels()
    {
        var llm = new LlmOptions { ApiKey = Environment.GetEnvironmentVariable("Llm__ApiKey") ?? string.Empty };
        var openAiKey = Environment.GetEnvironmentVariable("OPENAI_API_KEY")?.Trim() ?? string.Empty;
        Assert.True(llm.IsAnthropicConfigured && openAiKey.Length > 0, "Set Llm__ApiKey and OPENAI_API_KEY in the shell first.");
        using var http = new HttpClient { BaseAddress = new Uri(llm.BaseUrl) };
        using var claude = new AnthropicChatClient(http, llm);
        using var forTools = new HttpClient { Timeout = Timeout.InfiniteTimeSpan };
        using var withTools = new AnthropicToolClient(forTools, llm);
        using var forOpenAi = new HttpClient();
        var conversations = LookupRun.Load();
        var entrants = Entrants(claude, withTools, model => new OpenAiForTheTrial(openAiKey, model, forOpenAi), llm);

        var run = await LookupRun.AskAsync(claude, llm, entrants, conversations, LimitPounds);

        var verdict = LookupRun.Judge(conversations, entrants, run);
        output.WriteLine(string.Join('\n', verdict.Report));
        Assert.True(verdict.Failure is null, verdict.Failure);
    }
}
