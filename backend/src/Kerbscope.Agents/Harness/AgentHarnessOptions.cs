using Microsoft.Extensions.Configuration;

namespace Kerbscope.Agents.Harness;

/// <summary>Who finds and chooses the facts of an answer (#674).</summary>
public enum ChooseFactsWith
{
    /// <summary>Our steps look things up, and the AI chooses among the results.</summary>
    Steps,

    /// <summary>On trial: one agent looks things up with tools.</summary>
    Agent,

    /// <summary>On trial: one AI call reads every guide.</summary>
    AllGuides,

    /// <summary>On trial: one AI call writes the searches, the search finds a few guides, and one more call chooses among them.</summary>
    FoundGuides
}

/// <summary>
/// Server-owned runtime budgets and safety limits for the Kerbscope shared agent harness
/// (following Module 11 Agent Harness Engineering).
/// </summary>
public sealed class AgentHarnessOptions
{
    public const string SectionName = "AgentHarness";

    public bool Enabled { get; set; } = true;
    public int MaximumRunDurationSeconds { get; set; } = 120;
    public int MaximumConversationMessages { get; set; } = EarlierQuestions.Most;
    public int MaximumAvailableTools { get; set; } = 20;
    public int MaximumToolIterations { get; set; } = 5;

    /// <summary>The AI that chooses the specialist also writes a follow-up out again, for the search of our guides (#673).</summary>
    public bool RewriteFollowUps { get; set; }

    /// <summary>On trial (#674). Anything but the default is for a paid test only.</summary>
    public ChooseFactsWith ChooseWith { get; set; } = ChooseFactsWith.Steps;

    public static AgentHarnessOptions BindFrom(IConfiguration configuration)
    {
        ArgumentNullException.ThrowIfNull(configuration);
        var section = configuration.GetSection(SectionName);
        var options = new AgentHarnessOptions();

        if (bool.TryParse(section[nameof(Enabled)], out var enabled))
        {
            options.Enabled = enabled;
        }

        if (int.TryParse(section[nameof(MaximumRunDurationSeconds)], out var duration))
        {
            options.MaximumRunDurationSeconds = duration;
        }

        if (int.TryParse(section[nameof(MaximumConversationMessages)], out var messages))
        {
            options.MaximumConversationMessages = messages;
        }

        if (int.TryParse(section[nameof(MaximumAvailableTools)], out var tools))
        {
            options.MaximumAvailableTools = tools;
        }

        if (int.TryParse(section[nameof(MaximumToolIterations)], out var iterations))
        {
            options.MaximumToolIterations = iterations;
        }

        if (bool.TryParse(section[nameof(RewriteFollowUps)], out var rewrites))
        {
            options.RewriteFollowUps = rewrites;
        }

        if (section[nameof(ChooseWith)] is { Length: > 0 } way)
        {
            // A misspelt way would quietly be today's path, and then a trial would measure nothing.
            options.ChooseWith = Enum.TryParse<ChooseFactsWith>(way, ignoreCase: true, out var chosen) && Enum.IsDefined(chosen)
                ? chosen
                : throw new InvalidOperationException($"AgentHarness:ChooseWith must be one of {string.Join(", ", Enum.GetNames<ChooseFactsWith>())}.");
        }

        return options;
    }

    public void Validate()
    {
        // The web app waits 130 s for the API (TIMEOUT_MS in frontend/src/lib/api/proxy.ts), so a run must end first.
        if (MaximumRunDurationSeconds is < 5 or > 120)
        {
            throw new InvalidOperationException(
                "AgentHarness:MaximumRunDurationSeconds must be between 5 and 120.");
        }

        if (MaximumConversationMessages is < 1 or > EarlierQuestions.Most)
        {
            throw new InvalidOperationException(
                $"AgentHarness:MaximumConversationMessages must be between 1 and {EarlierQuestions.Most}.");
        }

        if (MaximumAvailableTools is < 1 or > 100)
        {
            throw new InvalidOperationException(
                "AgentHarness:MaximumAvailableTools must be between 1 and 100.");
        }

        if (MaximumToolIterations is < 1 or > 10)
        {
            throw new InvalidOperationException(
                "AgentHarness:MaximumToolIterations must be between 1 and 10.");
        }
    }
}

/// <summary>
/// Hub-and-spoke multi-agent orchestrator policy (following Module 12 Governed Multi-Agent System).
/// </summary>
public sealed class MultiAgentOptions
{
    public const string SectionName = "MultiAgent";

    public bool Enabled { get; set; } = true;
    public string OrchestratorName { get; set; } = "Kerbscope Orchestrator";
    public int MaximumHandoffs { get; set; } = 1;

    public static MultiAgentOptions BindFrom(IConfiguration configuration)
    {
        ArgumentNullException.ThrowIfNull(configuration);
        var section = configuration.GetSection(SectionName);
        var options = new MultiAgentOptions();

        if (bool.TryParse(section[nameof(Enabled)], out var enabled))
        {
            options.Enabled = enabled;
        }

        if (!string.IsNullOrWhiteSpace(section[nameof(OrchestratorName)]))
        {
            options.OrchestratorName = section[nameof(OrchestratorName)]!;
        }

        if (int.TryParse(section[nameof(MaximumHandoffs)], out var handoffs))
        {
            options.MaximumHandoffs = handoffs;
        }

        return options;
    }

    public void Validate()
    {
        if (string.IsNullOrWhiteSpace(OrchestratorName))
        {
            throw new InvalidOperationException("MultiAgent:OrchestratorName is required.");
        }

        if (MaximumHandoffs is < 1 or > 2)
        {
            throw new InvalidOperationException("MultiAgent:MaximumHandoffs must be 1 or 2.");
        }
    }
}
