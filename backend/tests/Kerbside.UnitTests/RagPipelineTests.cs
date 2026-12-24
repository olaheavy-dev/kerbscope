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
    public async Task OffTopicEvaluationSet_ReturnsNoCitations(string offTopicQuery)
    {
        var store = CreateSeedStore();

        var hits = await store.SearchAsync(new RagSearchRequest(offTopicQuery, TopK: 3));

        Assert.Empty(hits);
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
