using Kerbscope.Agents.Llm;
using Xunit.Abstractions;

namespace Kerbscope.Evals;

/// <summary>
/// Compares two models at choosing which facts an answer shows (#329). One run makes 120 calls, one for each of 60
/// questions and each model, and stops at <see cref="FactRun.LimitPounds"/>. Needs the owner's approval.
/// </summary>
public sealed class PaidFactEvals(ITestOutputHelper output)
{
    [PaidFact("evals-facts-paid")]
    public async Task ComparesTwoModelsAtChoosingFacts()
    {
        var llm = new LlmOptions { ApiKey = Environment.GetEnvironmentVariable("Llm__ApiKey") ?? string.Empty };
        Assert.True(llm.IsAnthropicConfigured, "Set Llm__ApiKey in the shell first.");
        using var http = new HttpClient { BaseAddress = new Uri(llm.BaseUrl) };
        using var ai = new AnthropicChatClient(http, llm);
        var questions = FactRun.Load(FactRun.Second);

        var run = await FactRun.AskAsync(ai, llm, questions);

        var verdict = FactRun.Judge(questions, run);
        output.WriteLine(string.Join('\n', verdict.Report));
        Assert.True(verdict.Failure is null, verdict.Failure);
    }
}
