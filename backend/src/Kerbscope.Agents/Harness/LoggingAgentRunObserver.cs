using Microsoft.Extensions.Logging;

namespace Kerbscope.Agents.Harness;

/// <summary>
/// Default structured lifecycle observer for agent runs. Records correlation metadata
/// (<c>AgentRunId</c>, <c>AgentName</c>, <c>EventType</c>) without logging UK registration plates.
/// </summary>
public sealed class LoggingAgentRunObserver(ILogger<LoggingAgentRunObserver> logger) : IAgentRunObserver
{
    public ValueTask OnEventAsync(AgentRunEvent runEvent, CancellationToken cancellationToken = default)
    {
        if (logger.IsEnabled(LogLevel.Information))
        {
            logger.LogInformation(
                "AgentRunEvent {EventType} for {AgentName} (RunId={AgentRunId}, Keys={DataKeys})",
                runEvent.Type,
                runEvent.AgentName,
                runEvent.RunId,
                string.Join(",", runEvent.Data.Keys));
        }

        return ValueTask.CompletedTask;
    }
}
