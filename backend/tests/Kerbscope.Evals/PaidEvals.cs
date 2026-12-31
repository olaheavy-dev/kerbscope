using Kerbscope.Agents.Llm;
using Xunit.Abstractions;

namespace Kerbscope.Evals;

/// <summary>
/// Runs only when KERBSCOPE_PAID_EVALS names its own make target, because every question is a paid AI call. Needs the owner's
/// approval each time.
/// </summary>
public sealed class PaidFactAttribute : FactAttribute
{
    public PaidFactAttribute(string target = "evals-paid")
    {
        if (!Runs(target, Environment.GetEnvironmentVariable("KERBSCOPE_PAID_EVALS")))
        {
            Skip = $"Paid AI calls. Run `make {target}` with the owner's approval.";
        }
    }

    internal static bool Runs(string target, string? asked) => asked == target;
}

/// <summary>
/// Scores the AI that chooses a specialist. One run of all the sets asks 225 questions, and one run of the
/// tuning sets 125. A question is asked at most twice. Each run stops at <see cref="PaidRun.LimitPounds"/>.
/// </summary>
public sealed class PaidEvals(ITestOutputHelper output)
{
    [PaidFact]
    public async Task TheAiSendsQuestionsToTheRightSpecialist()
    {
        // Only the tuning sets may shape the instructions. The unseen set was written without sight of them.
        var sets = Environment.GetEnvironmentVariable("KERBSCOPE_EVAL_SETS");
        var files = PaidRun.Files(sets).ToDictionary(file => file, EvalSet.Load);

        var llm = new LlmOptions { ApiKey = Environment.GetEnvironmentVariable("Llm__ApiKey") ?? string.Empty };
        Assert.True(llm.IsAnthropicConfigured, "Set Llm__ApiKey in the shell first.");
        using var http = new HttpClient { BaseAddress = new Uri(llm.BaseUrl) };
        using var ai = new AnthropicChatClient(http, llm);

        var run = await PaidRun.AskAsync(ai, llm, [.. files.Values.SelectMany(questions => questions)]);

        var verdict = PaidRun.Judge(files, run);
        output.WriteLine(string.Join('\n', verdict.Report));

        if (run.IsValid)
        {
            foreach (var (file, questions) in files)
            {
                var score = await EvalSet.RunAsync(
                    Path.GetFileNameWithoutExtension(file), questions, question => Task.FromResult(run.Answers[question]));
                output.WriteLine($"{file}: {score.Right} of {score.Total} right.");
                output.WriteLine(score.Details);
            }
        }

        Assert.True(verdict.Failure is null, verdict.Failure);
    }
}
