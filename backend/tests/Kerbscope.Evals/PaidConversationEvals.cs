using Kerbscope.Agents.Llm;
using Xunit.Abstractions;

namespace Kerbscope.Evals;

/// <summary>
/// Scores whole conversations with the real AI (#283): at most two calls for each message, each message asked at most
/// twice, and it stops at <see cref="ConversationRun.LimitPounds"/>. Needs the owner's approval.
/// </summary>
public sealed class PaidConversationEvals(ITestOutputHelper output)
{
    [PaidFact("evals-conversations-paid")]
    public async Task TheAiFollowsWholeConversations() => await RunAsync(rewrites: false);

    /// <summary>The same conversations with rewriting on (#673). Compare it with the run above, made on the same day.</summary>
    [PaidFact("evals-rewrites-paid")]
    public async Task TheAiFollowsWholeConversations_WithRewriting() => await RunAsync(rewrites: true);

    private async Task RunAsync(bool rewrites)
    {
        var llm = new LlmOptions { ApiKey = Environment.GetEnvironmentVariable("Llm__ApiKey") ?? string.Empty };
        Assert.True(llm.IsAnthropicConfigured, "Set Llm__ApiKey in the shell first.");
        using var http = new HttpClient { BaseAddress = new Uri(llm.BaseUrl) };
        using var ai = new AnthropicChatClient(http, llm);
        var conversations = ConversationRun.Load();

        var run = await ConversationRun.AskAsync(ai, llm, conversations, rewrites: rewrites);

        var verdict = ConversationRun.Judge(conversations, run);
        output.WriteLine(string.Join('\n', verdict.Report));
        Assert.True(verdict.Failure is null, verdict.Failure);
    }
}
