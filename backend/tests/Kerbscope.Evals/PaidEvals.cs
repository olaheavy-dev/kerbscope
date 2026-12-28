using Kerbscope.Agents.Llm;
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

/// <summary>
/// Scores the AI that chooses a specialist. One run of all the sets makes at most 225 calls, and one run of the
/// tuning sets at most 125. Each run stops at <see cref="PaidRun.LimitPounds"/>.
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

        output.WriteLine($"{run.Calls} calls, £{run.SpentPounds:0.0000} before VAT.");
        Assert.True(run.IsValid, $"This run is NOT VALID, so it has no score.\n{string.Join('\n', run.Failures)}");

        foreach (var (file, questions) in files)
        {
            var score = await EvalSet.RunAsync(
                Path.GetFileNameWithoutExtension(file), questions, question => Task.FromResult(run.Answers[question]));
            output.WriteLine($"{file}: {score.Right} of {score.Total} right.");
            output.WriteLine(score.Details);
        }

        var misses = PaidRun.Misses(files, run.Answers);
        output.WriteLine(misses.Count == 0 ? "Every pass mark in these sets is met." : string.Join('\n', misses));

        // The pass marks are for the run of all the sets. A tuning run only reports them.
        if (files.Count == PaidRun.Files("all").Count)
        {
            Assert.Empty(misses);
        }
    }
}
