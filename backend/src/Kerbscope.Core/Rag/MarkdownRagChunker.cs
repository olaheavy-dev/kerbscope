using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

namespace Kerbscope.Core.Rag;

/// <summary>
/// Structure-aware Markdown chunker that splits Kerbscope RAG seed documents by
/// section headings ("## [SECTION_REF] Title") so statutory clauses and MOT
/// inspection items remain intact rather than being severed at fixed token counts.
/// A line "Only for: word, word" under a heading keeps search from giving the passage to a question about something else.
/// "Second for: word, word" lets it come after another rule of law.
/// "### More of the rule" begins the end of the full text. People read it, and search and the AI do not.
/// "### In short: Name" begins a part in short words. When there is more than one, each has a line "Use for: word, word"
/// with the words that name its subject, and the most dangerous one is first. A part with no other line has no approved
/// words yet, so a question about it gets the full text. A part can also have these
/// lines, each after its words: "Until 2027-03-31: words" for a sentence that stops after that day, "Link: [name](https://...)"
/// and "Free advice: words".
/// </summary>
public static partial class MarkdownRagChunker
{
    [GeneratedRegex(@"^##\s+\[(?<ref>[^\]]+)\]\s+(?<title>.+)$", RegexOptions.CultureInvariant)]
    private static partial Regex SectionHeadingRegex();

    [GeneratedRegex(@"^###\s+In short:\s+(?<title>.+)$", RegexOptions.CultureInvariant)]
    private static partial Regex ShortHeadingRegex();

    private const string MoreHeading = "### More of the rule";
    private const string UseForLabel = "Use for:";
    private const string OnlyForLabel = "Only for:";
    private const string SecondForLabel = "Second for:";

    [GeneratedRegex(@"^(?<label>Use for|Until (?<day>\d{4}-\d{2}-\d{2})|Link|Free advice): *(?<value>.*)$", RegexOptions.CultureInvariant)]
    private static partial Regex LabelledLineRegex();

    [GeneratedRegex(@"^\[(?<name>[^\]]+)\]\((?<url>https://[^\s)]+)\)$", RegexOptions.CultureInvariant)]
    private static partial Regex LinkRegex();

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
        StringBuilder? moreBody = null;
        IReadOnlyList<string> onlyFor = [];
        IReadOnlyList<string> secondFor = [];
        var shortParts = new List<(string Title, StringBuilder Body)>();

        void FlushCurrent()
        {
            if (currentRef is null || currentTitle is null)
            {
                return;
            }

            // Search and the AI read one line. A person reads the paragraphs.
            var text = currentBody.ToString().Trim();
            var searchText = string.Join(' ', text.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));
            if (searchText.Length == 0)
            {
                return;
            }

            var content = $"{text}\n\n{moreBody?.ToString().Trim()}".TrimEnd();

            var parts = shortParts.Select(part => ParseShortPart(currentRef, part.Title, part.Body.ToString())).ToArray();
            if (parts.Any(part => part.UseFor.Count > 0) && parts.Any(part => part.UseFor.Count == 0))
            {
                throw new FormatException($"In '{currentRef}', give each of the short parts a line '{UseForLabel}', or none of them.");
            }

            var shortText = string.Concat(shortParts.Select(p => $"|{p.Title}|{p.Body}"));
            var hash = ComputeSha256($"{sourceId}|{currentRef}|{currentTitle}|{content}{shortText}");
            chunks.Add(new RagDocumentChunk(
                SourceId: sourceId,
                Collection: collection,
                SectionRef: currentRef,
                Title: currentTitle,
                Content: content,
                CanonicalUrl: canonicalUrl,
                Licence: licence,
                EffectiveDate: effectiveDate,
                ContentHash: hash)
            {
                SearchText = searchText,
                Where = metadata.GetValueOrDefault("where"),
                ShortParts = parts,
                OnlyFor = onlyFor,
                SecondFor = secondFor
            });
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
                shortParts.Clear();
                moreBody = null;
                onlyFor = [];
                secondFor = [];
            }
            else if (currentRef is not null && ShortHeadingRegex().Match(line) is { Success: true } shortHeading)
            {
                shortParts.Add((shortHeading.Groups["title"].Value.Trim(), new StringBuilder()));
            }
            else if (line.TrimEnd() == MoreHeading && moreBody is null && shortParts.Count == 0)
            {
                moreBody = new StringBuilder();
            }
            else if (currentRef is not null && line.StartsWith(OnlyForLabel, StringComparison.Ordinal))
            {
                onlyFor = SplitWords(line[OnlyForLabel.Length..]);
            }
            else if (currentRef is not null && line.StartsWith(SecondForLabel, StringComparison.Ordinal))
            {
                secondFor = SplitWords(line[SecondForLabel.Length..]);
            }
            else if (line.StartsWith("###", StringComparison.Ordinal))
            {
                // A mistyped heading would show in the full rule.
                throw new FormatException($"Unknown or misplaced heading '{line}' in source '{sourceId}'. Expected '{MoreHeading}', then '### In short: Name'.");
            }
            else if (currentRef is not null)
            {
                (shortParts.Count > 0 ? shortParts[^1].Body : moreBody ?? currentBody).AppendLine(line);
            }
        }

        FlushCurrent();
        return chunks;
    }

    // A comma inside a number, such as "40,000", does not end a word.
    [GeneratedRegex(@",(?!\d{3})")]
    private static partial Regex CommaRegex();

    private static ShortPart ParseShortPart(string sectionRef, string title, string body)
    {
        var lines = body.Split('\n').Select(line => line.Trim()).ToArray();
        var labelled = lines.Select(line => LabelledLineRegex().Match(line)).Where(match => match.Success).ToArray();
        IEnumerable<string> Values(string label) =>
            labelled.Where(match => match.Groups["label"].Value == label).Select(match => match.Groups["value"].Value);

        string[] useFor =
        [
            .. Values("Use for").SelectMany(SplitWords)
        ];
        var words = Paragraphs(lines.Where(line => !LabelledLineRegex().IsMatch(line)));
        if (useFor.Length == 0 && words.Length == 0)
        {
            throw new FormatException($"The short words '{title}' of '{sectionRef}' need words.");
        }

        return new ShortPart(title, useFor, words.Length == 0 ? null : words)
        {
            Dated = labelled.SingleOrDefault(match => match.Groups["day"].Success) is { } dated
                ? (DateOnly.ParseExact(dated.Groups["day"].Value, "yyyy-MM-dd", CultureInfo.InvariantCulture), dated.Groups["value"].Value)
                : null,
            Links = [.. Values("Link").Select(link => ParseLink(sectionRef, link))],
            FreeAdvice = Values("Free advice").SingleOrDefault()
        };
    }

    private static string[] SplitWords(string words) =>
        [.. CommaRegex().Split(words).Select(word => word.Trim()).Where(word => word.Length > 0)];

    /// <summary>As in Markdown: lines together are one paragraph, and an empty line begins the next.</summary>
    private static string Paragraphs(IEnumerable<string> lines) => string.Join('\n', string.Join('\n', lines)
        .Split("\n\n", StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
        .Select(paragraph => paragraph.Replace('\n', ' ')));

    private static PassageLink ParseLink(string sectionRef, string link) =>
        LinkRegex().Match(link) is { Success: true } match
            ? new PassageLink(match.Groups["name"].Value, match.Groups["url"].Value)
            : throw new FormatException($"The link '{link}' of '{sectionRef}' is not '[name](https://...)'.");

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
