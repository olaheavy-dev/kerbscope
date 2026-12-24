using Kerbside.Core.Rag;
using Kerbside.Infrastructure.Rag;

namespace Kerbside.UnitTests;

public sealed class RagPipelineTests
{
    private static SeedCorpusKnowledgeStore CreateSeedStore() =>
        new(Path.Combine(AppContext.BaseDirectory, "data", "rag-seed"));

    [Fact]
    public void MarkdownRagChunker_ParsesSectionsAndProducesDeterministicHash()
    {
        const string sample = """
            ---
            source_id: ukpga-2015-15
            collection: Statutes
            canonical_url: https://www.legislation.gov.uk/ukpga/2015/15/contents
            licence: OGL-3.0
            effective_date: 2015-10-01
            ---

            ## [CRA 2015 s.22] Short-term right to reject

            Full refund within 30 days of delivery.
            """;

        var first = MarkdownRagChunker.ParseDocument(sample);
        var second = MarkdownRagChunker.ParseDocument(sample);

        Assert.Single(first);
        Assert.Equal("CRA 2015 s.22", first[0].SectionRef);
        Assert.Equal(RagCollection.Statutes, first[0].Collection);
        Assert.Equal("OGL-3.0", first[0].Licence);
        Assert.Equal(first[0].ContentHash, second[0].ContentHash);
        Assert.Equal(64, first[0].ContentHash.Length);
    }

    [Fact]
    public void HybridRrfRanker_ComputesExpectedReciprocalRankFusionScore()
    {
        var score = HybridRrfRanker.ComputeRrfScore(lexicalRank: 1, semanticRank: 1, k: 60);
        Assert.Equal(2.0 / 61.0, score, precision: 10);
    }

    [Fact]
    public void SeedCorpusKnowledgeStore_LoadsAllExpectedCollections()
    {
        var store = CreateSeedStore();
        Assert.True(store.ChunkCount >= 16);
    }

    [Fact]
    public async Task TheTyrePassageFollowsManualSection523AndLinksToIt()
    {
        var hits = await CreateSeedStore().SearchAsync(new RagSearchRequest("tyre tread depth cord exposure", TopK: 2));

        var tyre = Assert.Single(hits, h => h.Chunk.SectionRef == "MOT 5.2.3");
        Assert.Equal(
            "https://www.gov.uk/guidance/mot-inspection-manual-for-private-passenger-and-light-commercial-vehicles/5-axles-wheels-tyres-and-suspension",
            tyre.Citation.CanonicalUrl);
        Assert.Contains("is a Dangerous defect (5.2.3(e))", tyre.Chunk.Content, StringComparison.Ordinal);
        Assert.Contains("cords exposed or damaged, is a Dangerous defect (5.2.3(d)(ii))", tyre.Chunk.Content, StringComparison.Ordinal);
        Assert.Contains("is a Major defect (5.2.3(d)(i))", tyre.Chunk.Content, StringComparison.Ordinal);
        Assert.Contains("more than 25 mm or 10% of the section width, whichever is greater", tyre.Chunk.Content, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData("Section 99 voluntary termination 50%", "CCA 1974 s.99", "OGL-3.0")]
    [InlineData("return faulty car within 30 days full refund", "CRA 2015 s.22", "OGL-3.0")]
    [InlineData("credit card deposit dealer misrepresentation Section 75", "CCA 1974 s.75", "OGL-3.0")]
    [InlineData("1.1.14 brake disc fractured insecure", "MOT 1.1.14", "OGL-3.0")]
    [InlineData("Category S structural write off", "UK-WRITEOFF-CAT", "OGL-3.0")]
    [InlineData("bought car online 14 day cooling off", "CCR 2013 reg.29", "OGL-3.0")]
    [InlineData("itemised written garage quote VAT labour hours", "PLAYBOOK-02", "kerbside-curated")]
    [InlineData("escalate dispute Motor Ombudsman Financial Ombudsman", "PLAYBOOK-01", "kerbside-curated")]
    [InlineData("ULEZ", "UK-CAZ-EURO", "OGL-3.0")]
    [InlineData("tyre tread depth cord exposure", "MOT 5.2.3", "OGL-3.0")]
    [InlineData("Can I get a refund?", "CRA 2015 s.22", "OGL-3.0")]
    [InlineData("How much tread is legal?", "MOT 5.2.3", "OGL-3.0")]
    [InlineData("Do I have to pay ULEZ?", "UK-CAZ-EURO", "OGL-3.0")]
    [InlineData("What is a Cat S write-off?", "UK-WRITEOFF-CAT", "OGL-3.0")]
    [InlineData("Should I buy a Cat S car", "UK-WRITEOFF-CAT", "OGL-3.0")]
    [InlineData("Is it safe to buy a Cat S car?", "UK-WRITEOFF-CAT", "OGL-3.0")]
    [InlineData("is cat s ok to buy", "UK-WRITEOFF-CAT", "OGL-3.0")]
    [InlineData("is a category-s car insurable", "UK-WRITEOFF-CAT", "OGL-3.0")]
    [InlineData("the dealer didn't say it was cat s", "UK-WRITEOFF-CAT", "OGL-3.0")]
    public async Task GoldenEvaluationSet_RetrievesExpectedSectionInTopTwo(
        string query,
        string expectedSectionRef,
        string expectedLicence)
    {
        var store = CreateSeedStore();

        var hits = await store.SearchAsync(new RagSearchRequest(query, TopK: 2));

        Assert.NotEmpty(hits);
        var match = Assert.Single(hits, h => h.Chunk.SectionRef == expectedSectionRef);
        Assert.Equal(expectedLicence, match.Citation.Licence);
        Assert.All(hits, h =>
        {
            Assert.False(string.IsNullOrWhiteSpace(h.Citation.CanonicalUrl));
            Assert.False(string.IsNullOrWhiteSpace(h.Citation.Licence));
        });
    }

    [Theory]
    [InlineData("best pizza restaurant in Leeds")]
    [InlineData("how to bake sourdough bread at home")]
    [InlineData("Premier League football scores tonight")]
    [InlineData("weather forecast in London today")]
    [InlineData("best coffee shops in the UK")]
    [InlineData("what is the capital of France")]
    [InlineData("recipe for spicy chicken curry")]
    [InlineData("train times from Leeds to Manchester")]
    [InlineData("who won the 2015 election")]
    [InlineData("24 hour pharmacy")]
    [InlineData("best movies of 1974")]
    [InlineData("9 to 5 jobs")]
    [InlineData("I have 75 cats")]
    [InlineData("the 2015 election")]
    [InlineData("what happened in 1974")]
    [InlineData("the year 2013 in review")]
    [InlineData("24 hours in Paris")]
    [InlineData("99 red balloons lyrics")]
    [InlineData("my 9 year old loves dinosaurs")]
    [InlineData("flights under 50 pounds")]
    [InlineData("chapter 22 of my novel")]
    [InlineData("what is new in version 5.2.3")]
    [InlineData("it's 24 hours until the party")]
    [InlineData("what's 9 times 9")]
    [InlineData("bus 56 to town")]
    [InlineData("the 100 metres world record")]
    [InlineData("29 February birthday ideas")]
    [InlineData("30 minute pasta recipe")]
    [InlineData("section 1974 of the stadium")]
    [InlineData("how fast is a Model S 100")]
    [InlineData("Galaxy S 24 phone price")]
    [InlineData("Galaxy S24 price")]
    [InlineData("section 24hr")]
    [InlineData("s 24hr gym")]
    [InlineData("section 75th street")]
    [InlineData("section 75A")]
    [InlineData("is a reg 24 car worth buying")]
    [InlineData("What does reg 24 mean?")]
    [InlineData("bought a reg 22 car")]
    public async Task OffTopicEvaluationSet_ReturnsNoCitations(string offTopicQuery)
    {
        var store = CreateSeedStore();

        var hits = await store.SearchAsync(new RagSearchRequest(offTopicQuery, TopK: 3));

        Assert.Empty(hits);
    }

    [Theory]
    [InlineData(" ")]
    [InlineData("1")]
    [InlineData("1,")]
    [InlineData("section ")]
    public async Task AVeryLongQuestionIsSearchedQuickly(string repeated)
    {
        var query = "section" + string.Concat(Enumerable.Repeat(repeated, 64_000 / repeated.Length)) + "x";
        var store = CreateSeedStore();
        await store.SearchAsync(new RagSearchRequest("warm up", TopK: 3));

        var timer = System.Diagnostics.Stopwatch.StartNew();
        await store.SearchAsync(new RagSearchRequest(query, TopK: 3));

        // Normally well under 100 ms. The slow pattern took over 5 seconds.
        Assert.True(timer.Elapsed < TimeSpan.FromSeconds(2), $"Took {timer.Elapsed}.");
    }

    [Fact]
    public async Task ATeslaModelNameIsNotASection()
    {
        var hits = await CreateSeedStore().SearchAsync(new RagSearchRequest("Is a Tesla Model S 75 ULEZ compliant?", TopK: 3));

        Assert.DoesNotContain(hits, h => h.Chunk.SectionRef == "CCA 1974 s.75");
    }

    [Theory]
    [InlineData("What does section 24 say?", "CRA 2015 s.24")]
    [InlineData("s.75 claim", "CCA 1974 s.75")]
    [InlineData("s 75 claim", "CCA 1974 s.75")]
    [InlineData("MOT 5.2.3", "MOT 5.2.3")]
    [InlineData("Section 99 voluntary termination", "CCA 1974 s.99")]
    [InlineData("sections 22 and 24", "CRA 2015 s.22")]
    [InlineData("sections 22 and 24", "CRA 2015 s.24")]
    [InlineData("reg 29 cooling off", "CCR 2013 reg.29")]
    [InlineData("what is regulation 29?", "CCR 2013 reg.29")]
    [InlineData("CRA 24", "CRA 2015 s.24")]
    [InlineData("what does CCA 99 say", "CCA 1974 s.99")]
    [InlineData("CCR 29", "CCR 2013 reg.29")]
    [InlineData("explain 9 of the Consumer Rights Act", "CRA 2015 s.9")]
    [InlineData("brake defect 1.1.14", "MOT 1.1.14")]
    [InlineData("tyre 5.2.3", "MOT 5.2.3")]
    [InlineData("chassis 6.1.1", "MOT 6.1.1")]
    [InlineData("MOT item 8.2.2", "MOT 8.2.2")]
    [InlineData("What does the CRA 2015 say?", "CRA 2015 s.22")]
    [InlineData("How does CRA 2015 protect me?", "CRA 2015 s.22")]
    [InlineData("What is the CCA 1974?", "CCA 1974 s.75")]
    [InlineData("What is the CCR 2013?", "CCR 2013 reg.29")]
    [InlineData("how do I use sec 75", "CCA 1974 s.75")]
    [InlineData("sect 75", "CCA 1974 s.75")]
    [InlineData("§75", "CCA 1974 s.75")]
    [InlineData("Section-75", "CCA 1974 s.75")]
    [InlineData("section (75)", "CCA 1974 s.75")]
    [InlineData("Section: 75", "CCA 1974 s.75")]
    [InlineData("section number 75", "CCA 1974 s.75")]
    [InlineData("make a section no. 75 claim", "CCA 1974 s.75")]
    [InlineData("can I make a s75 claim", "CCA 1974 s.75")]
    [InlineData("Does section no. 99 let me hand the car back", "CCA 1974 s.99")]
    [InlineData("ss 22 and 24", "CRA 2015 s.24")]
    [InlineData("sections 22-24", "CRA 2015 s.24")]
    [InlineData("s.22-24", "CRA 2015 s.24")]
    [InlineData("my car failed on 5.2.3", "MOT 5.2.3")]
    [InlineData("What does 5.2.3 mean on my certificate?", "MOT 5.2.3")]
    [InlineData("advisory notice 6.1.1", "MOT 6.1.1")]
    [InlineData("Rear suspension corroded 6.1.1", "MOT 6.1.1")]
    [InlineData("emissions test 8.2.2", "MOT 8.2.2")]
    [InlineData("smoke 8.2.2", "MOT 8.2.2")]
    [InlineData("wheel cord showing 5.2.3", "MOT 5.2.3")]
    public async Task NumberUsedAsASectionReference_FindsThatSection(string query, string expectedSectionRef)
    {
        var store = CreateSeedStore();

        var hits = await store.SearchAsync(new RagSearchRequest(query, TopK: 3));

        Assert.Contains(hits, h => h.Chunk.SectionRef == expectedSectionRef);
    }

    [Theory]
    [InlineData("Vehicle Excise Duty Expensive Car Supplement electric £50,000", "UK-VED-V149", "https://www.gov.uk/vehicle-tax-rate-tables")]
    [InlineData("Category S structural insurance write-off", "UK-WRITEOFF-CAT", "https://www.gov.uk/scrapped-and-written-off-vehicles/insurance-writeoffs")]
    [InlineData("Clean Air Zone ULEZ Euro 6 diesel", "UK-CAZ-EURO", "https://www.gov.uk/guidance/driving-in-a-clean-air-zone")]
    public async Task UkRulesTopics_CarryDedicatedOfficialCanonicalUrls(
        string query,
        string expectedSectionRef,
        string expectedCanonicalUrl)
    {
        var store = CreateSeedStore();

        var hits = await store.SearchAsync(new RagSearchRequest(query, RagCollection.UkRules, TopK: 1));

        Assert.Single(hits);
        Assert.Equal(expectedSectionRef, hits[0].Chunk.SectionRef);
        Assert.Equal(expectedCanonicalUrl, hits[0].Citation.CanonicalUrl);
    }

    [Fact]
    public void PgVectorSchemaSql_ContainsRequiredTablesAndIndexes()
    {
        Assert.Contains("CREATE EXTENSION IF NOT EXISTS vector;", PgVectorSchemaSql.CreateSchemaSql);
        Assert.Contains("CREATE TABLE IF NOT EXISTS rag_chunks", PgVectorSchemaSql.CreateSchemaSql);
        Assert.Contains("USING GIN (search_vector)", PgVectorSchemaSql.CreateSchemaSql);
        Assert.Contains("USING hnsw (embedding vector_cosine_ops)", PgVectorSchemaSql.CreateSchemaSql);
    }
}
