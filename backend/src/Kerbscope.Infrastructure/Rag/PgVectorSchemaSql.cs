namespace Kerbscope.Infrastructure.Rag;

/// <summary>
/// Canonical PostgreSQL 17 + pgvector schema for Kerbscope's RAG chunks table,
/// matching docs/architecture/RAG_CORPUS.md and ADR 0004.
/// </summary>
public static class PgVectorSchemaSql
{
    public const string CreateSchemaSql = """
        CREATE EXTENSION IF NOT EXISTS vector;

        CREATE TABLE IF NOT EXISTS rag_chunks (
            id uuid PRIMARY KEY,
            source_id text NOT NULL,
            collection text NOT NULL,
            section_ref text NOT NULL,
            title text NOT NULL,
            content text NOT NULL,
            canonical_url text NOT NULL,
            licence text NOT NULL,
            effective_date date NOT NULL,
            content_hash text NOT NULL,
            search_vector tsvector GENERATED ALWAYS AS (
                to_tsvector('english', coalesce(section_ref, '') || ' ' || coalesce(title, '') || ' ' || coalesce(content, ''))
            ) STORED,
            embedding vector(1536),
            ingested_at timestamptz NOT NULL DEFAULT now(),
            CONSTRAINT uq_rag_chunks_source_section UNIQUE (source_id, section_ref)
        );

        CREATE INDEX IF NOT EXISTS ix_rag_chunks_collection ON rag_chunks (collection);
        CREATE INDEX IF NOT EXISTS ix_rag_chunks_search_vector ON rag_chunks USING GIN (search_vector);
        CREATE INDEX IF NOT EXISTS ix_rag_chunks_embedding_hnsw ON rag_chunks USING hnsw (embedding vector_cosine_ops);
        """;
}
