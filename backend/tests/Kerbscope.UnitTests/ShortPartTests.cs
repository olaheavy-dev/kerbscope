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
        var passage = Parse("The full text.\n\nIts second line.\n\n### In short: Tread\n\nShort tread.\n\n### In short: Cuts\n\nUse for: cut, cut open\n\nShort cuts.");

        Assert.Equal("The full text.\n\nIts second line.", passage.Content.ReplaceLineEndings("\n"));
        Assert.Equal(["Tread", "Cuts"], passage.ShortParts.Select(p => p.Title));
        Assert.Equal(["Short tread.", "Short cuts."], passage.ShortParts.Select(p => p.Words));
        Assert.Empty(passage.ShortParts[0].UseFor);
        Assert.Equal(["cut", "cut open"], passage.ShortParts[1].UseFor);
        Assert.NotEqual(Parse("The full text.\n\nIts second line.").ContentHash, passage.ContentHash);
    }

    [Fact]
    public void APassageWithoutShortWordsHasNoPart()
    {
        var passage = Parse("The full text.");

        Assert.Empty(passage.ShortParts);
        Assert.Null(ShortPart.For("Any question?", passage.ShortParts));
    }

    [Theory]
    [InlineData("Full.\n\n### In short: Tread\n\n", "empty")]
    [InlineData("Full.\n\n### In short: Tread\n\nWords.\n\n### In short: Cuts\n\nWords.", "Use for:")]
    [InlineData("Full.\n\n### In short: Tread\n\nWords.\n\nLink: a checker", "is not '[name](https://...)'")]
    [InlineData("Full.\n\n### In sort: Tread\n\nWords.", "Unknown or misplaced heading")]
    [InlineData("Full.\n\n### In short: Tread\n\nWords.\n\n### More of the rule\n\nWords.", "misplaced heading")]
    public void AMistakeInTheFileStopsTheStart(string body, string says) =>
        Assert.Contains(says, Assert.Throws<FormatException>(() => Parse(body)).Message, StringComparison.Ordinal);

    [Theory]
    [InlineData("MOT 5.2.3", "Tyre tread", "How much tread is legal?", "Did the tyres pass?", "What does MOT 5.2.3 say?", "")]
    [InlineData("MOT 5.2.3", "Lumps, bulges and tears",
        "There is a bulge in my tyre", "theres a lump in the side of my tyre", "THERE'S A LUMP!", "the tread is lifting off", "I can see the cords",
        "theres a lump in the side of my tyre is that dangerous?")]
    [InlineData("MOT 5.2.3", "Cuts in a tyre", "My tyre has a cut in the side", "Is a 30 mm cut in the tread a fail?")]
    [InlineData("MOT 8.2.2", "The diesel filter",
        "Someone removed the DPF", "and the dpf has been taken off", "Is a dpf delete legal?", "What does MOT 8.2.2 say?", "What does the MOT say about a DPF?")]
    [InlineData("MOT 8.2.2", "Diesel smoke", "My diesel is smoking, will it pass?", "black smoke from the exhaust", "It has a dpf but there is smoke")]
    [InlineData("MOT 1.1.14", "Brake discs and drums", "Is a worn disc a fail?")]
    [InlineData("UK-CAZ-EURO", "Which zones", "Which cities have a clean air zone?", "Is there a low emission zone in Glasgow?", "What is the ULEZ?")]
    [InlineData("UK-CAZ-EURO", "Does my car meet the standard", "Is my diesel OK for the ULEZ?", "Does a Euro 5 diesel comply?", "Can I drive my car in Bristol?")]
    [InlineData("UK-CAZ-EURO", "Central London", "Do I pay to drive in central London?", "Is the ULEZ the same as the congestion charge?")]
    [InlineData("UK-VED-V149", "The usual rate", "How much is the vehicle tax?", "What is the road tax on a 2012 car?")]
    [InlineData("UK-VED-V149", "The extra for expensive cars", "What is the expensive car supplement?", "Is there luxury car tax over 40k?")]
    [InlineData("PLAYBOOK-02", "What a quote should show", "What should a garage quote include?", "Is a quote the same as an estimate?")]
    [InlineData("PLAYBOOK-02", "What you have to pay", "The garage did extra work without asking me", "Do I have to pay the bill?")]
    [InlineData("PLAYBOOK-01", "A dealer or a garage", "The dealer ignores my complaint, who do I go to next?", "Can the Motor Ombudsman help?")]
    [InlineData("PLAYBOOK-01", "Finance or a credit card", "How do I complain about my PCP?", "The lender ignores my complaint")]
    public void AQuestionGetsThePartThatItNames(string passage, string part, params string[] questions)
    {
        var parts = Passages.Single(p => p.SectionRef == passage).ShortParts;

        Assert.All(questions, question => Assert.Equal(part, ShortPart.For(question, parts)!.Title));
    }

    [Theory]
    [InlineData("a cute car")]
    [InlineData("a shortcut")]
    public void APartOfAWordIsNotTheWord(string question) =>
        Assert.Equal("one", ShortPart.For(question, [new("one", [], "1"), new("two", ["cut"], "2")])!.Title);

    [Fact]
    public void EveryPartCanShow()
    {
        var parts = Passages.SelectMany(p => p.ShortParts.Select(part => (Passage: p, Part: part))).ToArray();

        Assert.Equal(18, parts.Length);
        Assert.All(parts, x =>
        {
            var question = x.Part.UseFor.Count > 0 ? x.Part.UseFor[0] : string.Empty;
            Assert.Same(x.Part, ShortPart.For(question, x.Passage.ShortParts));
            Assert.All(x.Part.UseFor, word => Assert.Equal(word.ToLowerInvariant(), word));
        });
    }

    [Fact]
    public void APartCanHaveADatedSentenceLinksAdviceAndItsOwnPage()
    {
        var part = Assert.Single(Parse("Full.\n\n### In short: Tax\n\nOne line.\nThe next.\n\nA paragraph.\nUntil 2027-03-31: It is £200.\n\nLink: [A checker](https://a.test/x)\nFree advice: Get advice.\nSource: https://b.test").ShortParts);

        Assert.Equal("One line. The next.\nA paragraph.", part.Words);
        Assert.Equal("One line. The next.\nA paragraph. It is £200.", part.WordsOn(new DateOnly(2027, 3, 31)));
        Assert.Equal(part.Words, part.WordsOn(new DateOnly(2027, 4, 1)));
        Assert.Equal(new PassageLink("A checker", "https://a.test/x"), Assert.Single(part.Links));
        Assert.Equal(("Get advice.", "https://b.test"), (part.FreeAdvice, part.SourceUrl));
    }

    // The rules of Northern Ireland are not the same, for example for a cut in a tyre.
    [Fact]
    public void EachPassageSaysWhereItApplies() =>
        Assert.All(Passages, p => Assert.Equal(
            p.Collection == RagCollection.MotManual
                ? "These rules are for England, Scotland and Wales. [Northern Ireland has different MOT rules.](https://www.nidirect.gov.uk/articles/after-mot-vehicle-test)"
                : p.SectionRef == "PLAYBOOK-02"
                    ? "In Northern Ireland, ask [Consumerline](https://www.economy-ni.gov.uk/articles/consumerline-know-your-rights)."
                    : null,
            p.Where));

    /// <summary>25 mm is 10% of 250 mm, which the approved words work out for the reader.</summary>
    private static readonly string[] WorkedOut = ["250"];

    [Fact]
    public void TheShortWordsHaveNoFigureOrGradeThatTheFullTextDoesNotHave() =>
        Assert.All(Passages.SelectMany(p => p.ShortParts.Select(part => (p.Content, Words: part.WordsOn(default)))), x =>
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
