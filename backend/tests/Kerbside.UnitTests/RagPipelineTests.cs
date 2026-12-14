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

    [Theory]
    [InlineData("Section 99 voluntary termination 50%", "CCA 1974 s.99")]
    [InlineData("return faulty car within 30 days full refund", "CRA 2015 s.22")]
    [InlineData("credit card deposit dealer misrepresentation Section 75", "CCA 1974 s.75")]
    [InlineData("1.1.14 brake disc severely weakened", "MOT 1.1.14")]
    [InlineData("Category S structural write off", "UK-WRITEOFF-CAT")]
    [InlineData("bought car online 14 day cooling off", "CCR 2013 reg.29")]
    [InlineData("wet timing belt cambelt indicative repair cost", "BENCHMARK-01")]
    public async Task GoldenEvaluationSet_RetrievesExpectedSectionInTopTwo(
        string query,
        string expectedSectionRef)
    {
        var store = CreateSeedStore();

        var hits = await store.SearchAsync(new RagSearchRequest(query, TopK: 2));

        Assert.NotEmpty(hits);
        Assert.Contains(hits, h => h.Chunk.SectionRef == expectedSectionRef);
        Assert.All(hits, h =>
        {
            Assert.False(string.IsNullOrWhiteSpace(h.Citation.CanonicalUrl));
            Assert.False(string.IsNullOrWhiteSpace(h.Citation.Licence));
        });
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
