using Kerbscope.Agents.Llm;
using Xunit.Abstractions;

namespace Kerbscope.Evals;

/// <summary>Today's path and the two ways on trial, with the real AI (#674). Needs the owner's approval of its price and its marks.</summary>
public sealed class PaidLookupEvals(ITestOutputHelper output)
{
    /// <summary>The most that one run may cost, before VAT.</summary>
    private const decimal LimitPounds = 1.00m;

    [PaidFact("evals-lookup-paid")]
    public async Task TheWaysToChooseFacts_OnTheSameQuestions()
    {
        var llm = new LlmOptions { ApiKey = Environment.GetEnvironmentVariable("Llm__ApiKey") ?? string.Empty };
        Assert.True(llm.IsAnthropicConfigured, "Set Llm__ApiKey in the shell first.");
        using var http = new HttpClient { BaseAddress = new Uri(llm.BaseUrl) };
        using var ai = new AnthropicChatClient(http, llm);
        using var forTools = new HttpClient { Timeout = Timeout.InfiniteTimeSpan };
        using var withTools = new AnthropicToolClient(forTools, llm);
        var conversations = LookupRun.Load();

        var run = await LookupRun.AskAsync(ai, withTools, llm, conversations, LimitPounds);

        var verdict = LookupRun.Judge(conversations, run);
        output.WriteLine(string.Join('\n', verdict.Report));
        Assert.True(verdict.Failure is null, verdict.Failure);
    }
}
