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
    // A law beside a number that is not its own, and people who write the name of the law a little wrong.
    [InlineData("Should I use section 99 or the Consumer Rights Act?", "CCA 1974 s.99")]
    [InlineData("Under the Consumer Rights Act the dealer refused, so can I do a section 99 claim?", "CCA 1974 s.99")]
    [InlineData("does section 22 replace the Sale of Goods Act?", "CRA 2015 s.22")]
    [InlineData("misrepresentation act or section 99?", "CCA 1974 s.99")]
    [InlineData("Does section 22 still apply if I bought online under the Consumer Contracts Regulations?", "CRA 2015 s.22")]
    [InlineData("reg 29 and the consumer rights act", "CCR 2013 reg.29")]
    [InlineData("consumer right act 2015 section 22", "CRA 2015 s.22")]
    [InlineData("Consumer-Rights Act 2015 s22", "CRA 2015 s.22")]
    [InlineData("section 22 of the consumer's rights act", "CRA 2015 s.22")]
    [InlineData("section 99 Act 1974", "CCA 1974 s.99")]
    [InlineData("section 99 consumer finance act 1974", "CCA 1974 s.99")]
    [InlineData("section 22 of the new act", "CRA 2015 s.22")]
    [InlineData("How does a dealer act in 2026 under section 22?", "CRA 2015 s.22")]
    // Two laws, and each number belongs to its own.
    [InlineData("section 99 of the consumer rights act and section 22 of the consumer credit act", "")]
    [InlineData("What does section 22 of the Consumer Credit Act say, and is it like the Consumer Rights Act?", "")]
    [InlineData("sections 22 and 99 of the Consumer Credit Act", "CCA 1974 s.99")]
    [InlineData("Consumer Credit Act 1974, section 22", "")]
    // Laws that we have nothing from, with no list of their names.
    [InlineData("section 22 of the consumer contract regulations", "")]
    [InlineData("section 22 of the Theft Act", "")]
    [InlineData("section 99 of the data protection act", "")]
    [InlineData("section 22 of the sales of goods act", "")]
    [InlineData("section 22 of SOGA", "")]
    [InlineData("Companies Act 2006 section 99", "")]
    // Two sections with a law beside one of them: the other can be of any.
    [InlineData("Can I use section 99 or section 22 of the Consumer Rights Act?", "CRA 2015 s.22, CCA 1974 s.99")]
    [InlineData("Consumer Rights Act section 22 or section 99?", "CRA 2015 s.22, CCA 1974 s.99")]
    [InlineData("regulation 29 or section 22 of the Consumer Rights Act", "CCR 2013 reg.29, CRA 2015 s.22")]
    [InlineData("CRA s.22 and s.99", "CRA 2015 s.22, CCA 1974 s.99")]
    [InlineData("CRA 22 or s99", "CRA 2015 s.22, CCA 1974 s.99")]
    [InlineData("CRA 22 and 99", "CRA 2015 s.22")]
    // The same number twice, once with a law and once alone: alone it can be of any.
    [InlineData("Does section 22 apply here, and how is it different from section 22 of the Consumer Credit Act?", "CRA 2015 s.22")]
    [InlineData("How is section 22 of the Consumer Credit Act different from section 22?", "CRA 2015 s.22")]
    [InlineData("Is section 22 of the Consumer Credit Act like section 22 CCA?", "")]
    [InlineData("Is section 22 of the Consumer Credit Act like section 22 of the Consumer Rights Act?", "CRA 2015 s.22")]
    // A law near the number that is not said to be its law.
    [InlineData("If I use section 99 the Consumer Rights Act does not matter, right?", "CCA 1974 s.99")]
    [InlineData("If I can't use the Consumer Rights Act, what is section 99?", "CCA 1974 s.99")]
    [InlineData("Which applies, Consumer Rights Act 2015, section 99 or both?", "CCA 1974 s.99")]
    [InlineData("section 99, consumer rights act 2015, which is best", "CCA 1974 s.99")]
    [InlineData("section 99 claim using consumer rights act 2015", "CCA 1974 s.99")]
    [InlineData("section 99 alongside consumer rights act 2015", "CCA 1974 s.99")]
    [InlineData("section 99 & consumer rights act 2015", "CCA 1974 s.99")]
    // Other ways to cite a section.
    [InlineData("section 22(1) of the Consumer Credit Act", "")]
    [InlineData("section 99(1)(a) of the Consumer Credit Act", "CCA 1974 s.99")]
    [InlineData("Consumer Credit Act, section 22", "")]
    [InlineData("Consumer Credit Act: section 22", "")]
    [InlineData("Consumer Credit Act (section 22)", "")]
    [InlineData("the Consumer Credit Act's section 22", "")]
    // Names of laws that are short, misspelt, or of the same year.
    [InlineData("section 22 of the Insurance Act 2015", "")]
    [InlineData("section 99 of the Rehabilitation of Offenders Act 1974", "")]
    [InlineData("section 99 of the consumer act", "CCA 1974 s.99")]
    [InlineData("section 99 of the credit act", "CCA 1974 s.99")]
    [InlineData("section 99 of the consumer finance act", "CCA 1974 s.99")]
    [InlineData("section 99 of the cosumer credit act", "CCA 1974 s.99")]
    [InlineData("section 22 of the customer rights act", "CRA 2015 s.22")]
    public void TheQuestionNamesASection(string question, string expected) =>
        Assert.Equal(expected, string.Join(", ", new[] { FourteenDays, ThirtyDays, Ending }
            .Where(passage => HybridRrfRanker.NamesSection(question, passage)).Select(passage => passage.SectionRef)));

    /// <summary>
    /// Many questions of one kind: a law stands in the question, but not as the law of the number. Then the number still finds
    /// its section, as it did before #597. With "of the" between them, only the right law does.
    /// </summary>
    [Fact]
    public void ALawElsewhereInTheQuestion_TakesNoSectionAway()
    {
        string[] laws = ["Consumer Rights Act", "Consumer Rights Act 2015", "CRA", "Consumer Credit Act", "Consumer Credit Act 1974", "CCA",
            "Consumer Contracts Regulations", "Sale of Goods Act", "Sale of Goods Act 1979", "Misrepresentation Act", "Companies Act 2006"];
        string[] apart = ["should i use {0} or the {1}", "{1} or {0}", "{0} and the {1}", "the {1} and {0}", "{0} instead of the {1}",
            "is {0} better than the {1}", "difference between {0} and the {1}", "the {1} does not apply, is {0} any use",
            "the {1} says 30 days but they say {0} applies", "{0} versus the {1}", "{0} or section 9 of the {1}", "section 9 of the {1} or {0}",
            "{1} section 9 and {0}", "difference between {0} and section 9 of the {1}", "{0} alongside {1}", "{0} plus {1}", "using {0} the {1} does not matter",
            "does {0} apply, and is it {0} of the {1}", "is {0} of the {1} like {0}", "{1} {0}, and then {0}"];
        var wrong = (from passage in new[] { FourteenDays, ThirtyDays, Ending }
                     let number = passage.SectionRef.Split(' ')[2].Replace("s.", "section ").Replace("reg.", "regulation ")
                     from law in laws
                     from words in apart
                     let question = string.Format(System.Globalization.CultureInfo.InvariantCulture, words, number, law)
                     where !HybridRrfRanker.NamesSection(question, passage)
                     select question).ToList();

        Assert.Empty(wrong);
    }

    [Theory]
    [InlineData("section {0} of the {1}")]
    [InlineData("what does s.{0} of {1} say")]
    [InlineData("section {0} {1}")]
    [InlineData("s{0} under the {1}")]
    [InlineData("{1} section {0}")]
    [InlineData("{1} s{0} claim")]
    [InlineData("in the {1}, what does section {0} mean")]
    public void TheLawOfANumber_DecidesWhichSectionItIs(string words)
    {
        (string Name, string Short)[] laws = [("Consumer Rights Act", "CRA"), ("Consumer Rights Act 2015", "CRA"), ("CRA", "CRA"),
            ("Consumer Credit Act", "CCA"), ("Consumer Credit Act 1974", "CCA"), ("CCA 1974", "CCA"), ("Sale of Goods Act", ""), ("Companies Act 2006", "")];
        foreach (var (passage, number, own) in new[] { (ThirtyDays, 22, "CRA"), (Ending, 99, "CCA") })
        {
            Assert.All(laws, law => Assert.Equal(
                law.Short == own,
                HybridRrfRanker.NamesSection(string.Format(System.Globalization.CultureInfo.InvariantCulture, words, number, law.Name), passage)));
        }
    }

    /// <summary>The route of the search takes 16 KB, and anybody can call it. A pattern that looks back too much takes seconds.</summary>
    [Theory]
    [InlineData("s.9,s.9 or ")]
    [InlineData("section 9,")]
    [InlineData("section 9(1)")]
    [InlineData("9, ")]
    [InlineData("cra ")]
    [InlineData("cra 9 and ")]
    [InlineData("consumer rights act 2015 ")]
    [InlineData("act 2015 section ")]
    [InlineData("section 9 of the act of ")]
    [InlineData(" ")]
    [InlineData(".")]
    [InlineData(" . ")]
    [InlineData(" (")]
    [InlineData(" : ")]
    [InlineData("s.(")]
    [InlineData("a ")]
    public void ALongHostileQuestion_IsReadQuickly(string part)
    {
        foreach (var start in new[] { "", "section 9 ", "cra " })
        {
            var question = start + string.Concat(Enumerable.Repeat(part, 16_000 / part.Length));
            var watch = System.Diagnostics.Stopwatch.StartNew();

            HybridRrfRanker.NamesSection(question, ThirtyDays);

            Assert.True(watch.ElapsedMilliseconds < 500, $"{watch.ElapsedMilliseconds} ms for \"{start}\" and many \"{part}\".");
        }
    }

    private static string Sections(IEnumerable<RagSearchHit> hits) => string.Join(", ", hits.Select(hit => hit.Chunk.SectionRef));

    private static RagDocumentChunk Passage(string section) =>
        new("test", RagCollection.Statutes, section, section, "Words", "https://www.legislation.gov.uk", "OGL", new DateOnly(2027, 1, 1), "hash");

    private static RagSearchHit Hit(RagDocumentChunk passage) =>
        new(passage, 0, 0, 0, new RagCitation(passage.SectionRef, passage.Title, passage.CanonicalUrl, passage.Licence));
}
