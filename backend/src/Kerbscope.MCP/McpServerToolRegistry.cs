using System.Reflection;
using Microsoft.Extensions.DependencyInjection;
using ModelContextProtocol.Server;

namespace Kerbscope.MCP;

/// <summary>
/// Builds the filtered set of <see cref="McpServerTool"/> instances strictly matching
/// <see cref="McpOptions.AllowedTools"/> so excluded tools are neither listed nor callable.
/// </summary>
public static class McpServerToolRegistry
{
    private static readonly Type[] ToolContainerTypes =
    [
        typeof(UkVehicleDataMcpTools),
        typeof(CarVerifierMcpTools)
    ];

    public static IReadOnlyList<McpServerTool> BuildAllowedTools(McpOptions options)
    {
        ArgumentNullException.ThrowIfNull(options);
        options.Validate();

        if (!options.Enabled)
        {
            return [];
        }

        var allowed = new HashSet<string>(options.AllowedTools, StringComparer.Ordinal);
        var tools = new List<McpServerTool>();

        foreach (var toolType in ToolContainerTypes)
        {
            foreach (var method in toolType.GetMethods(BindingFlags.Public | BindingFlags.Instance))
            {
                var attr = method.GetCustomAttribute<McpServerToolAttribute>();
                if (attr is null || string.IsNullOrWhiteSpace(attr.Name))
                {
                    continue;
                }

                if (!allowed.Contains(attr.Name))
                {
                    continue;
                }

                var capturedType = toolType;
                tools.Add(McpServerTool.Create(
                    method,
                    request => request.Services is not null
                        ? request.Services.GetRequiredService(capturedType)
                        : throw new InvalidOperationException($"Service provider unavailable for MCP tool '{attr.Name}'.")));
            }
        }

        return tools;
    }
}
