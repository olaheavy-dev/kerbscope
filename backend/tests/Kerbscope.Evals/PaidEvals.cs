using System.Collections.Concurrent;
using Kerbscope.Agents.Harness;
using Kerbscope.Agents.Llm;
using Kerbscope.Agents.Orchestrators;
using Xunit.Abstractions;

namespace Kerbscope.Evals;

/// <summary>
/// Runs only when KERBSCOPE_PAID_EVALS is 1, because every question is a paid AI call. Needs the owner's
/// approval each time.
/// </summary>
public sealed class PaidFactAttribute : FactAttribute
{
    public PaidFactAttribute()
    {
        if (Environment.GetEnvironmentVariable("KERBSCOPE_PAID_EVALS") != "1")
        {
            Skip = "Paid AI calls. Run `make evals-paid` with the owner's approval.";
        }
    }
}

/// <summary>Scores the AI that chooses a specialist, on 165 questions. One run makes at most 165 calls.</summary>
public sealed class PaidEvals(ITestOutputHelper output)
{
    [PaidFact]
    public async Task TheAiSendsQuestionsToTheRightSpecialist()
    {
        var llm = new LlmOptions { ApiKey = Environment.GetEnvironmentVariable("Llm__ApiKey") ?? string.Empty };
        Assert.True(llm.IsAnthropicConfigured, "Set Llm__ApiKey in the shell first.");
        using var http = new HttpClient { BaseAddress = new Uri(llm.BaseUrl) };
        using var ai = new AnthropicChatClient(http, llm);
        var chooser = new SpecialistChooser(new MultiAgentOptions(), new AgentHarnessOptions(), ai, llm);

        // Written and labelled without sight of the prompt. Do not tune the prompt to the unseen set.
        var unseen = await ScoreAsync("Unseen", "routing-unseen.json");
        var first = await ScoreAsync("Routing", "routing.json");

        Assert.True(unseen.Right >= 95, $"Only {unseen.Right} of {unseen.Total} unseen questions right.");
        Assert.True(first.Right >= 60, $"Only {first.Right} of {first.Total} right.");

        async Task<EvalScore> ScoreAsync(string name, string file)
        {
            var questions = EvalSet.Load(file);
            var answers = new ConcurrentDictionary<string, string>(StringComparer.Ordinal);
            await Parallel.ForEachAsync(questions, new ParallelOptions { MaxDegreeOfParallelism = 5 }, async (question, ct) =>
            {
                var decision = await chooser.ChooseAsync(new AgentRunRequest(question.Question), ct);
                answers[question.Question] = decision?.SelectedAgent.Id ?? "asked the person";
            });

            var score = await EvalSet.RunAsync(name, questions, question => Task.FromResult(answers[question]));
            output.WriteLine($"{name}: {score.Right} of {score.Total} right.");
            output.WriteLine(score.Details);
            return score;
        }
    }
}
