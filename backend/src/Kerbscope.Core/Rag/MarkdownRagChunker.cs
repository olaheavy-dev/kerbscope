using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

namespace Kerbscope.Core.Rag;

/// <summary>
/// Structure-aware Markdown chunker that splits Kerbscope RAG seed documents by
/// section headings ("## [SECTION_REF] Title") so statutory clauses and MOT
/// inspection items remain intact rather than being severed at fixed token counts.
/// </summary>
public static partial class MarkdownRagChunker
{
    [GeneratedRegex(@"^##\s+\[(?<ref>[^\]]+)\]\s+(?<title>.+)$", RegexOptions.CultureInvariant)]
    private static partial Regex SectionHeadingRegex();

    public static IReadOnlyList<RagDocumentChunk> ParseDocument(string markdown)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(markdown);

        var lines = markdown.Replace("\r\n", "\n", StringComparison.Ordinal).Split('\n');
        var (metadata, bodyStartIndex) = ParseFrontmatter(lines);

        var sourceId = RequireMetadata(metadata, "source_id");
        var collectionRaw = RequireMetadata(metadata, "collection");
        if (!Enum.TryParse<RagCollection>(collectionRaw, ignoreCase: true, out var collection))
        {
            throw new FormatException($"Unknown RAG collection '{collectionRaw}' in source '{sourceId}'.");
        }

        var canonicalUrl = RequireMetadata(metadata, "canonical_url");
        var licence = RequireMetadata(metadata, "licence");
        var effectiveDateRaw = RequireMetadata(metadata, "effective_date");
        if (!DateOnly.TryParseExact(effectiveDateRaw, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var effectiveDate))
        {
            throw new FormatException($"Invalid effective_date '{effectiveDateRaw}' in source '{sourceId}'. Expected yyyy-MM-dd.");
        }

        var chunks = new List<RagDocumentChunk>();
        string? currentRef = null;
        string? currentTitle = null;
        var currentBody = new StringBuilder();

        void FlushCurrent()
        {
            if (currentRef is null || currentTitle is null)
            {
                return;
            }

            var content = currentBody.ToString().Trim();
            if (content.Length == 0)
            {
                return;
            }

            var hash = ComputeSha256($"{sourceId}|{currentRef}|{currentTitle}|{content}");
            chunks.Add(new RagDocumentChunk(
                SourceId: sourceId,
                Collection: collection,
                SectionRef: currentRef,
                Title: currentTitle,
                Content: content,
                CanonicalUrl: canonicalUrl,
                Licence: licence,
                EffectiveDate: effectiveDate,
                ContentHash: hash));
        }

        for (var i = bodyStartIndex; i < lines.Length; i++)
        {
            var line = lines[i];
            var match = SectionHeadingRegex().Match(line);
            if (match.Success)
            {
                FlushCurrent();
                currentRef = match.Groups["ref"].Value.Trim();
                currentTitle = match.Groups["title"].Value.Trim();
                currentBody.Clear();
            }
            else if (currentRef is not null)
            {
                currentBody.AppendLine(line);
            }
        }

        FlushCurrent();
        return chunks;
    }

    private static (Dictionary<string, string> Metadata, int BodyStartIndex) ParseFrontmatter(string[] lines)
    {
        if (lines.Length == 0 || lines[0].Trim() != "---")
        {
            throw new FormatException("RAG seed Markdown documents must begin with YAML frontmatter delimited by '---'.");
        }

        var metadata = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        for (var i = 1; i < lines.Length; i++)
        {
            var line = lines[i].Trim();
            if (line == "---")
            {
                return (metadata, i + 1);
            }

            if (line.Length == 0)
            {
                continue;
            }

            var colonIndex = line.IndexOf(':', StringComparison.Ordinal);
            if (colonIndex <= 0)
            {
                throw new FormatException($"Invalid frontmatter line '{line}'. Expected 'key: value'.");
            }

            var key = line[..colonIndex].Trim();
            var value = line[(colonIndex + 1)..].Trim();
            metadata[key] = value;
        }

        throw new FormatException("Unterminated YAML frontmatter in RAG seed Markdown document.");
    }

    private static string RequireMetadata(Dictionary<string, string> metadata, string key)
    {
        if (!metadata.TryGetValue(key, out var value) || string.IsNullOrWhiteSpace(value))
        {
            throw new FormatException($"Missing required frontmatter field '{key}'.");
        }

        return value;
    }

    private static string ComputeSha256(string input)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(input));
        return Convert.ToHexStringLower(bytes);
    }
}
