using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using Kerbscope.Core.Rag;
using Kerbscope.Infrastructure.Rag;

namespace Kerbscope.UnitTests;

/// <summary>The short words of a passage: how the file holds them, and which part a question gets (#539).</summary>
public sealed partial class ShortPartTests
{
    private static readonly string Seed = Path.Combine(AppContext.BaseDirectory, "data", "rag-seed");

    private static readonly RagDocumentChunk[] Passages =
    [
        .. Directory.GetFiles(Seed, "*.md", SearchOption.AllDirectories)
            .SelectMany(file => MarkdownRagChunker.ParseDocument(File.ReadAllText(file)))
    ];

    private static RagDocumentChunk Parse(string body) => Assert.Single(MarkdownRagChunker.ParseDocument($"""
        ---
        source_id: a
        collection: MotManual
        canonical_url: https://example.test
        licence: OGL-3.0
        effective_date: 2026-01-01
        ---

        ## [MOT 1] A title

        {body}
        """));

    [Fact]
    public void APassageKeepsItsFullTextApartFromItsParts()
    {
        var passage = Parse("The full text.\n\nIts second line.\n\n### In short: Tread\n\nUse for: tread\n\nShort tread.\n\n### In short: Cuts\n\nUse for: cut, cut open\n\nShort cuts.");

        Assert.Equal("The full text.\n\nIts second line.", passage.Content.ReplaceLineEndings("\n"));
        Assert.Equal("The full text. Its second line.", passage.SearchText);
        Assert.Equal(["Tread", "Cuts"], passage.ShortParts.Select(p => p.Title));
        Assert.Equal(["Short tread.", "Short cuts."], passage.ShortParts.Select(p => p.Words));
        Assert.Equal(["tread"], passage.ShortParts[0].UseFor);
        Assert.Equal(["cut", "cut open"], passage.ShortParts[1].UseFor);
        Assert.NotEqual(Parse("The full text.\n\nIts second line.").ContentHash, passage.ContentHash);
    }

    [Fact]
    public void APassageWithoutShortWordsHasNoPart()
    {
        var passage = Parse("The full text.");

        Assert.Empty(passage.ShortParts);
        Assert.Null(PassageWords.For("Any question?", passage.ShortParts));
    }

    [Theory]
    [InlineData("Full.\n\n### In short: Tread\n\n", "need words")]
    [InlineData("Full.\n\n### In short: Tread\n\nUse for: tread\n\nWords.\n\n### In short: Cuts\n\nWords.", "Use for:")]
    [InlineData("Full.\n\n### In sort: Tread\n\nWords.", "Unknown or misplaced heading")]
    [InlineData("Full.\n\n### In short: Tread\n\nWords.\n\n### More of the rule\n\nWords.", "misplaced heading")]
    public void AMistakeInTheFileStopsTheStart(string body, string says) =>
        Assert.Contains(says, Assert.Throws<FormatException>(() => Parse(body)).Message, StringComparison.Ordinal);

    private const string Lumps = "Lumps, bulges and tears";
    private const string Tread = "Tyre tread";
    private const string Cuts = "Cuts in a tyre";
    private const string Smoke = "Diesel smoke";
    private const string Filter = "The diesel filter";
    private const string Structure = "Rust on the car's structure";
    private const string Subframe = "The subframe";

    [Theory]
    [InlineData("MOT 5.2.3", Tread, "How much tread is legal?", "Is my tyre too worn?|all", "What is the minimum tread depth?", "Is 1.5mm of tread a fail?|all")]
    [InlineData("MOT 5.2.3", Lumps, "There is a bulge in my tyre", "theres a lump in the side of my tyre", "THERE'S A LUMP!", "I can see the cords|all",
        "theres a lump in the side of my tyre is that dangerous?")]
    [InlineData("MOT 5.2.3", Cuts, "My tyre has a cut in the side", "Is a 30 mm cut a fail?|all")]
    [InlineData("MOT 5.2.3", $"{Tread}|{Cuts}", "my tyre has 1 mm tread and a small cut", "Is a 30 mm cut in the tread a fail?|all")]
    [InlineData("MOT 5.2.3", $"{Lumps}|{Cuts}", "a lump and a cut")]
    [InlineData("MOT 5.2.3", $"{Lumps}|{Tread}", "tread has separated from the tyre")]
    [InlineData("MOT 8.2.2", Filter, "Someone removed the DPF", "Is a dpf delete legal?", "What does the MOT say about a DPF?")]
    [InlineData("MOT 8.2.2", Smoke, "My diesel is smoking, will it pass?", "black smoke from the exhaust")]
    [InlineData("MOT 8.2.2", $"{Smoke}|{Filter}", "dpf removed and it smokes", "It has a dpf but there is smoke")]
    [InlineData("MOT 6.1.1", Structure, "My chassis is corroded, is that a fail?|all")]
    [InlineData("MOT 6.1.1", $"{Structure}|{Subframe}", "subframe is corroded, will it fail the MOT?|all")]
    [InlineData("MOT 1.1.14", "Brake discs and drums", "Is a worn disc a fail?|all")]
    public void AQuestionGetsThePartsThatItNames(string passage, string expected, params string[] questions)
    {
        var parts = PartsOf(passage);

        // "|all" marks a question with a word that we do not know, such as "too".
        Assert.All(questions, question => Assert.Equal(
            question.EndsWith("|all", StringComparison.Ordinal) ? parts : [.. parts.Where(part => expected.Split('|').Contains(part.Title))],
            ShortPart.For(question.Replace("|all", "", StringComparison.Ordinal), parts)));
    }

    [Theory]
    [InlineData("MOT 5.2.3", "the tread is coming off my tyre", "is a buldge in my tyre legal", "a blister on the tyre",
        "my tyre is split", "tread failed on my tyre", "ripped tyre", "slits in my tyre", "a bump on the tyre", "Did the tyres pass?", "What does MOT 5.2.3 say?", "", "a shortcut")]
    [InlineData("MOT 8.2.2", "black soot from the diesel exhaust", "diesel failed on emissions", "What does MOT 8.2.2 say?")]
    [InlineData("MOT 6.1.1", "the floor has gone", "the subfram is rotten")]
    public void AQuestionThatNamesNoPartForCertainGetsThemAll(string passage, params string[] questions) =>
        Assert.All(questions, question => Assert.Equal(PartsOf(passage), ShortPart.For(question, PartsOf(passage))));

    // The words of one part can tell a person that a dangerous car is all right, for example the 1.6 mm of tread to
    // somebody who sees a bulge. So this makes the questions: each word of each part, with each mistake of one letter, with
    // each word of the other parts, and with damage that we do not know. None may lose a part that applies.
    // So "worn" is not a word of the tread: one letter makes it "torn".
    [Fact]
    public void NoQuestionGetsLessThanWhatApplies()
    {
        string[] unknown = ["blistered", "split", "ripped", "slit", "bumpy", "soot", "cracked", "failed", "melted", "perished", "coming off", "falling apart", "holed", "gone"];
        var tried = 0;
        var lost = new List<string>();
        foreach (var parts in Passages.Select(p => p.ShortParts).Where(parts => parts.Count > 1))
        {
            foreach (var (part, word) in parts.SelectMany(part => part.UseFor.Select(word => (part, word))))
            {
                foreach (var said in Mistakes(word).Append(word))
                {
                    Try(parts, $"Is my car legal with {said}?", part);
                }

                foreach (var (other, second) in parts.SelectMany(other => other.UseFor.Select(second => (other, second))))
                {
                    Try(parts, $"It has {word} and {second}, is it safe?", part, other);
                }

                foreach (var damage in unknown)
                {
                    Try(parts, $"The {word} is {damage}", [.. parts]);
                }
            }
        }

        Assert.True(tried > 20_000, $"{tried} questions");
        Assert.Empty(lost.Take(20));

        void Try(IReadOnlyList<ShortPart> parts, string question, params ShortPart[] applies)
        {
            tried++;
            if (applies.Except(ShortPart.For(question, parts)).Any())
            {
                lost.Add(question);
            }
        }
    }

    /// <summary>Each way to write a word with one letter left out, doubled or added, wrong, or in the place of the next.</summary>
    private static IEnumerable<string> Mistakes(string word)
    {
        for (var i = 0; i < word.Length; i++)
        {
            yield return word.Remove(i, 1);
            if (i + 1 < word.Length)
            {
                yield return word[..i] + word[i + 1] + word[i] + word[(i + 2)..];
            }

            for (var letter = 'a'; letter <= 'z'; letter++)
            {
                yield return word.Insert(i, letter.ToString());
                yield return word[..i] + letter + word[(i + 1)..];
            }
        }
    }

    // For example, the test for a subframe is not the test for the rest of the structure.
    [Fact]
    public void APartWithoutApprovedWordsGivesTheFullText()
    {
        var parts = Parse("Full.\n\n### In short: Sill\n\nUse for: sill\n\nShort sill.\n\n### In short: Floor\n\nUse for: floor").ShortParts;

        Assert.Null(PassageWords.For("a sill and the floor", parts));
        Assert.Null(PassageWords.For("a hole", parts));
        Assert.Equal(new PassageWords(null, "Short sill."), Assert.Single(PassageWords.For("a sill", parts)!));
    }

    [Theory]
    [InlineData("subframe corroded")]
    [InlineData("rear sub-frame corroded")]
    [InlineData("rear sub frame rust mot")]
    [InlineData("sub-frame rusted through")]
    [InlineData("rusty subframes")]
    [InlineData("Is a subframe legal?")]
    public void AQuestionAboutASubframeGetsItsOwnWords(string question) =>
        Assert.Contains(
            "The subframe is a strong frame under the car that holds parts such as the suspension. The car fails its MOT if a subframe is badly rusted. If it is cracked, broken or likely to fail, that is Dangerous: do not drive until it is repaired.",
            PassageWords.For(question, PartsOf("MOT 6.1.1"))!.Select(words => words.Words));

    [Fact]
    public void AQuestionOnTwoPartsGetsAHeadingForEach() =>
        Assert.Equal([Tread, Cuts], PassageWords.For("1 mm of tread and a cut", PartsOf("MOT 5.2.3"))!.Select(words => words.Title));

    /// <summary>
    /// The owner approved each of these words. After a change that the owner has approved too, copy the new mark from the
    /// failure of this test.
    /// </summary>
    private static readonly Dictionary<string, string> Approved = new()
    {
        ["MOT 1.1.14, Brake discs and drums"] = "47c45362c48e15a2",
        ["MOT 5.2.3, Cuts in a tyre"] = "0fe6933f37ae3119",
        ["MOT 5.2.3, Lumps, bulges and tears"] = "292fee566ba52173",
        ["MOT 5.2.3, Tyre tread"] = "6bdec683d3a56119",
        ["MOT 6.1.1, Rust on the car's structure"] = "c40beb76b3ebbfcd",
        ["MOT 6.1.1, The subframe"] = "d363bd5deaae92d7",
        ["MOT 8.2.2, Diesel smoke"] = "5adcf45b30a1b7c7",
        ["MOT 8.2.2, The diesel filter"] = "07025f628f5bfb9c",
        ["MOT Appendix A, Rust near a mounting"] = "3096889a1687b26f"
    };

    [Fact]
    public void OnlyTheOwnerChangesTheShortWords() =>
        Assert.Equal(
            Approved.OrderBy(x => x.Key, StringComparer.Ordinal).Select(x => $"[\"{x.Key}\"] = \"{x.Value}\""),
            Passages.SelectMany(p => p.ShortParts.Where(part => part.Words is not null).Select(part => (Key: $"{p.SectionRef}, {part.Title}", Mark: Mark(part))))
                .OrderBy(x => x.Key, StringComparer.Ordinal).Select(x => $"[\"{x.Key}\"] = \"{x.Mark}\""));

    private static string Mark(ShortPart part) =>
        Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(part.Words!)))[..16];

    private static IReadOnlyList<ShortPart> PartsOf(string passage) => Passages.Single(p => p.SectionRef == passage).ShortParts;

    [Fact]
    public void TheWordsOfAPartAreInLowerCase() =>
        Assert.All(Passages.SelectMany(p => p.ShortParts).SelectMany(part => part.UseFor), word => Assert.Equal(word.ToLowerInvariant(), word));

    // The rules of Northern Ireland are not the same, for example for a cut in a tyre.
    [Fact]
    public void EveryMotPassageSaysWhereItApplies() =>
        Assert.All(Passages, p => Assert.Equal(
            p.Collection == RagCollection.MotManual
                ? "These rules are for England, Scotland and Wales. [Northern Ireland has different MOT rules.](https://www.nidirect.gov.uk/articles/after-mot-vehicle-test)"
                : null,
            p.Where));

    /// <summary>25 mm is 10% of 250 mm, which the approved words work out for the reader.</summary>
    private static readonly string[] WorkedOut = ["250"];

    [Fact]
    public void TheShortWordsHaveNoFigureOrGradeThatTheFullTextDoesNotHave() =>
        Assert.All(Passages.SelectMany(p => p.ShortParts.Where(part => part.Words is not null).Select(part => (p.Content, Words: part.Words!))), x =>
        {
            Assert.All(
                Figure().Matches(x.Words).Select(m => m.Value).Except(WorkedOut),
                figure => Assert.Contains(figure, x.Content, StringComparison.Ordinal));
            if (x.Words.Contains("Dangerous", StringComparison.Ordinal))
            {
                Assert.Contains("Dangerous", x.Content, StringComparison.Ordinal);
            }

            if (x.Words.Contains("do not drive", StringComparison.Ordinal))
            {
                Assert.Contains("must be repaired before you can drive it", x.Content, StringComparison.Ordinal);
            }
        });

    // A long passage has many everyday words, such as "car" and "drive", and those match questions about something else.
    [Fact]
    public async Task SearchDoesNotReadTheEndOfTheRuleOrTheShortWords()
    {
        var passage = Parse("Zebra one.\n\n### More of the rule\n\nGiraffe two.\n\n### In short: All\n\nElephant three.");
        Assert.Equal("Zebra one.\n\nGiraffe two.", passage.Content);
        Assert.Equal("Zebra one.", passage.SearchText);
        Assert.Equal("Zebra one.", Parse("Zebra one.").SearchText);

        Assert.NotEmpty(HybridRrfRanker.Rank("zebra", [passage], 1));
        Assert.Empty(HybridRrfRanker.Rank("giraffe", [passage], 1));
        Assert.Empty(HybridRrfRanker.Rank("elephant", [passage], 1));

        var hit = Assert.Single(await new SeedCorpusKnowledgeStore(Seed).SearchAsync(new RagSearchRequest("MOT 5.2.3", TopK: 1)));
        Assert.Contains("Normal undulations", hit.Chunk.Content, StringComparison.Ordinal);
        Assert.DoesNotContain("Normal undulations", hit.Chunk.SearchText, StringComparison.Ordinal);
        Assert.DoesNotContain("###", hit.Chunk.Content, StringComparison.Ordinal);
    }

    [GeneratedRegex(@"\d+(?:\.\d+)?")]
    private static partial Regex Figure();
}
