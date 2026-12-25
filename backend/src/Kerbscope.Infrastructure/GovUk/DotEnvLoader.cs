namespace Kerbscope.Infrastructure.GovUk;

/// <summary>
/// Lightweight .env loader for local development. Reads key=value pairs from a
/// git-ignored .env file into process environment variables without overwriting
/// values already exported in the shell or CI environment.
/// </summary>
public static class DotEnvLoader
{
    public static int LoadIfPresent(string filePath)
    {
        if (!File.Exists(filePath))
        {
            return 0;
        }

        var loaded = 0;
        foreach (var rawLine in File.ReadAllLines(filePath))
        {
            var line = rawLine.Trim();
            if (line.Length == 0 || line.StartsWith('#'))
            {
                continue;
            }

            if (line.StartsWith("export ", StringComparison.Ordinal))
            {
                line = line["export ".Length..].TrimStart();
            }

            var eqIndex = line.IndexOf('=', StringComparison.Ordinal);
            if (eqIndex <= 0)
            {
                continue;
            }

            var key = line[..eqIndex].Trim();
            var value = line[(eqIndex + 1)..].Trim();

            if (value.Length >= 2 &&
                ((value[0] == '"' && value[^1] == '"') || (value[0] == '\'' && value[^1] == '\'')))
            {
                value = value[1..^1];
            }

            if (string.IsNullOrWhiteSpace(key))
            {
                continue;
            }

            if (string.IsNullOrEmpty(Environment.GetEnvironmentVariable(key)))
            {
                Environment.SetEnvironmentVariable(key, value);
                loaded++;
            }
        }

        return loaded;
    }
}
