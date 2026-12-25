using Microsoft.Extensions.AI;
using Microsoft.Extensions.AI.Evaluation;

namespace Kerbscope.Evals;

/// <summary>The right answers for one question, given to the evaluator with the result.</summary>
public sealed class ExpectedAnswer(string expected) : EvaluationContext("Expected", expected)
{
    public string Value { get; } = expected;
}

/// <summary>
/// Marks a result right when one of its lines is the expected answer. It compares text, so it calls
/// no AI and costs nothing.
/// </summary>
public sealed class ExpectedAnswerEvaluator : IEvaluator
{
    public const string MetricName = "Correct";

    public IReadOnlyCollection<string> EvaluationMetricNames => [MetricName];

    public ValueTask<EvaluationResult> EvaluateAsync(
        IEnumerable<ChatMessage> messages,
        ChatResponse modelResponse,
        ChatConfiguration? chatConfiguration = null,
        IEnumerable<EvaluationContext>? additionalContext = null,
        CancellationToken cancellationToken = default)
    {
        var expected = additionalContext?.OfType<ExpectedAnswer>().SingleOrDefault()
            ?? throw new InvalidOperationException("Give the expected answer with each question.");
        var correct = modelResponse.Text.Split('\n').Contains(expected.Value, StringComparer.Ordinal);
        var reason = $"Expected {expected.Value}. Got {modelResponse.Text.ReplaceLineEndings(", ")}.";

        var metric = new BooleanMetric(MetricName, correct, reason)
        {
            Interpretation = new EvaluationMetricInterpretation(
                correct ? EvaluationRating.Exceptional : EvaluationRating.Unacceptable,
                failed: !correct,
                reason),
        };
        return new(new EvaluationResult(metric));
    }
}
