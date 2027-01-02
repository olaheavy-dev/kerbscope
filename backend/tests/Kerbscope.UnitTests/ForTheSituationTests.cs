using Kerbscope.Core.Rag;

namespace Kerbscope.UnitTests;

/// <summary>What every search does after it has found its passages (#626, #671).</summary>
public sealed class ForTheSituationTests
{
    private static readonly RagDocumentChunk FourteenDays = Passage("CCR 2013 reg.29") with { OnlyFor = ["online"], SecondFor = ["delivery"] };
    private static readonly RagDocumentChunk ThirtyDays = Passage("CRA 2015 s.22");
    private static readonly RagDocumentChunk Ending = Passage("CCA 1974 s.99");

    [Theory]
    [InlineData("picked it up 9 days ago from a dealer and the engine light is on", "CRA 2015 s.22")]
    [InlineData("i did not buy it online and the engine light is on", "CRA 2015 s.22")]
    [InlineData("is there a delivery rule", "CRA 2015 s.22, CCR 2013 reg.29")]
    [InlineData("what does regulation 29 say", "CCR 2013 reg.29, CRA 2015 s.22")]
    public void APassageForOneSituation_ShowsOnlyInThatSituation(string question, string expected) =>
        Assert.Equal(expected, Sections(HybridRrfRanker.ForTheSituation(question, [Hit(FourteenDays), Hit(ThirtyDays)])));

    [Fact]
    public void WithNoSituation_TheOrderStays() =>
        Assert.Equal("CCA 1974 s.99, CRA 2015 s.22", Sections(HybridRrfRanker.ForTheSituation("can i end it", [Hit(Ending), Hit(ThirtyDays)])));

    [Theory]
    [InlineData("Section 99 voluntary termination 50%", "CCA 1974 s.99")]
    [InlineData("what is s.22", "CRA 2015 s.22")]
    [InlineData("does reg 29 apply", "CCR 2013 reg.29")]
    [InlineData("CCA 1974 s99", "CCA 1974 s.99")]
    [InlineData("i have 22 days and 99 pounds", "")]
    // The law that the question names must be the law of the section (#597).
    [InlineData("What does section 22 of the Consumer Rights Act say?", "CRA 2015 s.22")]
    [InlineData("What does section 22 of the Consumer Credit Act say?", "")]
    [InlineData("In the Consumer Credit Act 1974, what is section 22?", "")]
    [InlineData("cca s22", "")]
    [InlineData("section 99 of the consumer rights act 2015", "")]
    [InlineData("regulation 29 of the CRA", "")]
    [InlineData("section 22 of the Sale of Goods Act", "")]
    [InlineData("section 99 of the Companies Act 2006", "")]
    [InlineData("section 22 of the act", "CRA 2015 s.22")]
    [InlineData("How must a dealer act under section 22?", "CRA 2015 s.22")]
    [InlineData("section 99 of the CCA and section 22 of the CRA", "CRA 2015 s.22, CCA 1974 s.99")]
    [InlineData("Consumer Rights Act section 22 or Consumer Contracts Regulations reg 29", "CCR 2013 reg.29, CRA 2015 s.22")]
    public void TheQuestionNamesASection(string question, string expected) =>
        Assert.Equal(expected, string.Join(", ", new[] { FourteenDays, ThirtyDays, Ending }
            .Where(passage => HybridRrfRanker.NamesSection(question, passage)).Select(passage => passage.SectionRef)));

    private static string Sections(IEnumerable<RagSearchHit> hits) => string.Join(", ", hits.Select(hit => hit.Chunk.SectionRef));

    private static RagDocumentChunk Passage(string section) =>
        new("test", RagCollection.Statutes, section, section, "Words", "https://www.legislation.gov.uk", "OGL", new DateOnly(2027, 1, 1), "hash");

    private static RagSearchHit Hit(RagDocumentChunk passage) =>
        new(passage, 0, 0, 0, new RagCitation(passage.SectionRef, passage.Title, passage.CanonicalUrl, passage.Licence));
}
