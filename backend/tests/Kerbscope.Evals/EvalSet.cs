using System.Text.Json;
using Microsoft.Extensions.AI;
using Microsoft.Extensions.AI.Evaluation;
using Microsoft.Extensions.AI.Evaluation.Reporting.Storage;

namespace Kerbscope.Evals;

public sealed record EvalQuestion(string Id, string Question, string Expected);

public sealed record EvalScore(int Total, IReadOnlyList<string> WrongIds, string Details)
{
    public int Right => Total - WrongIds.Count;
}

/// <summary>Asks every question in a file, scores the answers and saves them for the report.</summary>
public static class EvalSet
{
    // One name for the whole run, so the report shows routing and search together.
    private static readonly string RunName =
        DateTime.UtcNow.ToString("yyyyMMdd'T'HHmmss", System.Globalization.CultureInfo.InvariantCulture);

    public static IReadOnlyList<EvalQuestion> Load(string fileName)
    {
        var path = Path.Combine(AppContext.BaseDirectory, "Data", fileName);
        return JsonSerializer.Deserialize<List<EvalQuestion>>(File.ReadAllText(path), JsonSerializerOptions.Web)
            ?? throw new InvalidOperationException($"{fileName} is empty.");
    }

    /// <param name="answer">Returns one answer on each line.</param>
    public static async Task<EvalScore> RunAsync(
        string name,
        IReadOnlyList<EvalQuestion> questions,
        Func<string, Task<string>> answer)
    {
        var reporting = DiskBasedReportingConfiguration.Create(
            storageRootPath: Environment.GetEnvironmentVariable("KERBSCOPE_EVAL_RESULTS")
                ?? Path.Combine(AppContext.BaseDirectory, "eval-results"),
            evaluators: [new ExpectedAnswerEvaluator()],
            enableResponseCaching: false,
            executionName: RunName);

        var wrong = new List<string>();
        var details = new List<string>();
        foreach (var question in questions)
        {
            await using var run = await reporting.CreateScenarioRunAsync($"{name}.{question.Id}");
            var result = await run.EvaluateAsync(
                [new ChatMessage(ChatRole.User, question.Question)],
                new ChatResponse(new ChatMessage(ChatRole.Assistant, await answer(question.Question))),
                additionalContext: [new ExpectedAnswer(question.Expected)]);

            var metric = result.Get<BooleanMetric>(ExpectedAnswerEvaluator.MetricName);
            if (metric.Value != true)
            {
                wrong.Add(question.Id);
                details.Add($"{question.Id}: \"{question.Question}\" {metric.Reason}");
            }
        }

        return new(questions.Count, wrong, string.Join(Environment.NewLine, details));
    }
}
