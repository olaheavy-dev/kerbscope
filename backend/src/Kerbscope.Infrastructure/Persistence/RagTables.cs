using Kerbscope.Core.Rag;
using Kerbscope.Core.Recalls;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using NpgsqlTypes;
using Pgvector;

namespace Kerbscope.Infrastructure.Persistence;

/// <summary>
/// The tables of the RAG system (#669, docs/architecture/RAG_CORPUS.md). The ingestion job fills them, and the app only reads
/// sources, passages and recalls. The app does so from step 6 of #653.
/// </summary>
internal static class RagTables
{
    /// <summary>How many numbers every vector has. A model with another size needs a column of its own.</summary>
    public const int Numbers = 1536;

    private static readonly string VectorType = $"vector({Numbers})";
    private static readonly string HalfVectorType = $"halfvec({Numbers})";

    /// <summary>One spelling for each collection, so a search cannot miss passages that were written under another.</summary>
    private static readonly string IsCollection = OneOf<RagCollection>("collection");

    private static string OneOf<TEnum>(string column)
        where TEnum : struct, Enum => $"{column} IN ('{string.Join("', '", Enum.GetNames<TEnum>())}')";

    public static void Add(ModelBuilder modelBuilder)
    {
        // No schema here: EF Core's snapshot leaves it out, and then always sees a change. It goes where the tables go.
        modelBuilder.HasPostgresExtension("vector");

        modelBuilder.Entity<RagSourceRow>(table =>
        {
            table.ToTable("rag_sources", check =>
            {
                check.HasCheckConstraint("ck_rag_sources_licence", "btrim(licence) <> ''");
                check.HasCheckConstraint("ck_rag_sources_check_every_days", "check_every_days > 0");
                check.HasCheckConstraint("ck_rag_sources_live_generation", "live_generation > 0");
                check.HasCheckConstraint("ck_rag_sources_collection", IsCollection);
                check.HasCheckConstraint("ck_rag_sources_kind", OneOf<RagSourceKind>("kind"));
                check.HasCheckConstraint("ck_rag_sources_state", OneOf<RagSourceState>("state"));
            });
            table.HasKey(row => row.SourceId).HasName("rag_sources_pkey");
            table.Property(row => row.SourceId).HasColumnName("source_id");
            table.Property(row => row.Collection).HasColumnName("collection").HasConversion<string>();
            table.Property(row => row.Kind).HasColumnName("kind").HasConversion<string>();
            table.Property(row => row.Address).HasColumnName("address");
            table.Property(row => row.Licence).HasColumnName("licence");
            table.Property(row => row.State).HasColumnName("state").HasConversion<string>();
            table.Property(row => row.CheckEveryDays).HasColumnName("check_every_days");
            table.Property(row => row.LiveGeneration).HasColumnName("live_generation");
            table.Property(row => row.LastCheckedAt).HasColumnName("last_checked_at");
            table.Property(row => row.LastChangedAt).HasColumnName("last_changed_at");
        });

        modelBuilder.Entity<RagDocumentVersionRow>(table =>
        {
            table.ToTable("rag_document_versions");
            table.HasKey(row => row.VersionId).HasName("rag_document_versions_pkey");
            table.HasAlternateKey(row => new { row.SourceId, row.VersionId }).HasName("uq_rag_document_versions_source_version");
            table.Property(row => row.VersionId).HasColumnName("version_id").ValueGeneratedNever();
            table.Property(row => row.SourceId).HasColumnName("source_id");
            table.Property(row => row.Content).HasColumnName("content");
            table.Property(row => row.ContentHash).HasColumnName("content_hash");
            table.Property(row => row.FetchedAt).HasColumnName("fetched_at");
            OfSource(table, row => row.SourceId, "rag_document_versions_source_id_fkey");
            table.HasIndex(row => new { row.SourceId, row.FetchedAt }).HasDatabaseName("ix_rag_document_versions_source_fetched");
        });

        modelBuilder.Entity<RagChunkRow>(table =>
        {
            table.ToTable("rag_chunks", check =>
            {
                check.HasCheckConstraint("ck_rag_chunks_generation", "generation > 0");
                check.HasCheckConstraint("ck_rag_chunks_collection", IsCollection);
                check.HasCheckConstraint("ck_rag_chunks_review_state", "review_state IN ('approved', 'source_changed')");
            });
            table.HasKey(row => row.ChunkId).HasName("rag_chunks_pkey");
            table.Property(row => row.ChunkId).HasColumnName("chunk_id").ValueGeneratedNever();
            table.Property(row => row.SourceId).HasColumnName("source_id");
            table.Property(row => row.Generation).HasColumnName("generation");
            table.Property(row => row.VersionId).HasColumnName("version_id");
            table.Property(row => row.Collection).HasColumnName("collection").HasConversion<string>();
            table.Property(row => row.SectionRef).HasColumnName("section_ref");
            table.Property(row => row.Title).HasColumnName("title");
            table.Property(row => row.Content).HasColumnName("content");
            table.Property(row => row.SearchText).HasColumnName("search_text");
            table.Property(row => row.CanonicalUrl).HasColumnName("canonical_url");
            table.Property(row => row.EffectiveDate).HasColumnName("effective_date");
            table.Property(row => row.ContentHash).HasColumnName("content_hash");
            table.Property(row => row.ReviewState).HasColumnName("review_state");
            table.Property(row => row.EmbeddingModel).HasColumnName("embedding_model");
            table.Property(row => row.Embedding).HasColumnName("embedding").HasColumnType(VectorType);
            table.Property(row => row.IngestedAt).HasColumnName("ingested_at");
            table.Property(row => row.SearchWords).HasColumnName("search_words");
            table.HasGeneratedTsVectorColumn(
                row => row.SearchWords, "english", row => new { row.SectionRef, row.Title, row.SearchText });
            OfSource(table, row => row.SourceId, "rag_chunks_source_id_fkey");
            // With the source, so that a passage cannot name a document of another source.
            table.HasOne<RagDocumentVersionRow>().WithMany().HasForeignKey(row => new { row.SourceId, row.VersionId })
                .HasPrincipalKey(row => new { row.SourceId, row.VersionId })
                .OnDelete(DeleteBehavior.Restrict).HasConstraintName("rag_chunks_version_id_fkey");
            // With the generation, so that a new one is written beside the one that people see.
            table.HasIndex(row => new { row.SourceId, row.SectionRef, row.Generation }).IsUnique()
                .HasDatabaseName("uq_rag_chunks_source_section_generation");
            table.HasIndex(row => new { row.SourceId, row.VersionId }).HasDatabaseName("ix_rag_chunks_source_version");
            table.HasIndex(row => row.SearchWords).HasMethod("gin").HasDatabaseName("ix_rag_chunks_search_words");
            table.HasIndex(row => row.Embedding).HasMethod("hnsw").HasOperators("vector_cosine_ops")
                .HasDatabaseName("ix_rag_chunks_embedding");
        });

        modelBuilder.Entity<RagRecallChunkRow>(table =>
        {
            table.ToTable("rag_recall_chunks", check => check.HasCheckConstraint("ck_rag_recall_chunks_kind", OneOf<RecallKind>("kind")));
            // With the model, so that vectors of a new model are written beside those that people search.
            table.HasKey(row => new { row.RecallNumber, row.EmbeddingModel }).HasName("rag_recall_chunks_pkey");
            table.Property(row => row.RecallNumber).HasColumnName("recall_number");
            table.Property(row => row.SourceId).HasColumnName("source_id");
            table.Property(row => row.Kind).HasColumnName("kind").HasConversion<string>();
            table.Property(row => row.Make).HasColumnName("make");
            table.Property(row => row.Models).HasColumnName("models");
            table.Property(row => row.LaunchedOn).HasColumnName("launched_on");
            table.Property(row => row.Content).HasColumnName("content");
            table.Property(row => row.ContentHash).HasColumnName("content_hash");
            table.Property(row => row.EmbeddingModel).HasColumnName("embedding_model");
            table.Property(row => row.Embedding).HasColumnName("embedding").HasColumnType(HalfVectorType);
            table.Property(row => row.IngestedAt).HasColumnName("ingested_at");
            OfSource(table, row => row.SourceId, "rag_recall_chunks_source_id_fkey");
            table.HasIndex(row => row.SourceId).HasDatabaseName("ix_rag_recall_chunks_source");
            table.HasIndex(row => row.Embedding).HasMethod("hnsw").HasOperators("halfvec_cosine_ops")
                .HasDatabaseName("ix_rag_recall_chunks_embedding");
        });

        modelBuilder.Entity<RecallFileRow>(table =>
        {
            table.ToTable("recall_files");
            table.HasKey(row => row.SourceId).HasName("recall_files_pkey");
            table.Property(row => row.SourceId).HasColumnName("source_id");
            table.Property(row => row.Content).HasColumnName("content");
            table.Property(row => row.ContentHash).HasColumnName("content_hash");
            table.Property(row => row.LineCount).HasColumnName("line_count");
            table.Property(row => row.DownloadedOn).HasColumnName("downloaded_on");
            OfSource(table, row => row.SourceId, "recall_files_source_id_fkey");
        });

        modelBuilder.Entity<RagEmbeddingRow>(table =>
        {
            table.ToTable("rag_embedding_cache");
            table.HasKey(row => new { row.TextHash, row.EmbeddingModel }).HasName("rag_embedding_cache_pkey");
            table.Property(row => row.TextHash).HasColumnName("text_hash");
            table.Property(row => row.EmbeddingModel).HasColumnName("embedding_model");
            table.Property(row => row.Embedding).HasColumnName("embedding").HasColumnType(VectorType);
            table.Property(row => row.CreatedAt).HasColumnName("created_at");
        });

        modelBuilder.Entity<RagIngestionRunRow>(table =>
        {
            table.ToTable("rag_ingestion_runs", check => check.HasCheckConstraint("ck_rag_ingestion_runs_result", OneOf<RagRunResult>("result")));
            table.HasKey(row => row.RunId).HasName("rag_ingestion_runs_pkey");
            table.Property(row => row.RunId).HasColumnName("run_id").ValueGeneratedNever();
            table.Property(row => row.SourceId).HasColumnName("source_id");
            table.Property(row => row.StartedAt).HasColumnName("started_at");
            table.Property(row => row.FinishedAt).HasColumnName("finished_at");
            table.Property(row => row.Result).HasColumnName("result").HasConversion<string>();
            table.Property(row => row.Added).HasColumnName("added");
            table.Property(row => row.Changed).HasColumnName("changed");
            table.Property(row => row.Removed).HasColumnName("removed");
            table.Property(row => row.Problem).HasColumnName("problem");
            OfSource(table, row => row.SourceId, "rag_ingestion_runs_source_id_fkey");
            table.HasIndex(row => new { row.SourceId, row.StartedAt }).HasDatabaseName("ix_rag_ingestion_runs_source_started");
        });
    }

    /// <summary>A source with rows cannot be deleted by accident.</summary>
    private static void OfSource<TRow>(
        EntityTypeBuilder<TRow> table, System.Linq.Expressions.Expression<Func<TRow, object?>> sourceId, string name)
        where TRow : class =>
        table.HasOne<RagSourceRow>().WithMany().HasForeignKey(sourceId).OnDelete(DeleteBehavior.Restrict).HasConstraintName(name);
}

internal enum RagSourceKind
{
    OwnFile,
    GovUkPage,
    Act,
    RecallsFile
}

/// <summary>A stopped source is no longer in our files, and search does not find it.</summary>
internal enum RagSourceState
{
    Watched,
    Stopped
}

/// <summary>A run that still says "Running" the day after was cut off.</summary>
internal enum RagRunResult
{
    Running,
    Unchanged,
    Published,
    Failed
}

/// <summary>An official page, an Act or one of our own files, and how often to look for a change.</summary>
internal sealed class RagSourceRow
{
    public required string SourceId { get; set; }
    public required RagCollection Collection { get; set; }
    public required RagSourceKind Kind { get; set; }
    public required string Address { get; set; }
    public required string Licence { get; set; }
    public required RagSourceState State { get; set; }
    public int CheckEveryDays { get; set; }

    /// <summary>The generation of its passages that people see. Empty until the first one is published.</summary>
    public int? LiveGeneration { get; set; }

    public DateTimeOffset? LastCheckedAt { get; set; }
    public DateTimeOffset? LastChangedAt { get; set; }
}

/// <summary>A document as we fetched it. Never changed after it is written.</summary>
internal sealed class RagDocumentVersionRow
{
    public Guid VersionId { get; set; }
    public required string SourceId { get; set; }
    public required string Content { get; set; }
    public required string ContentHash { get; set; }
    public DateTimeOffset FetchedAt { get; set; }
}

/// <summary>One passage in one generation.</summary>
internal sealed class RagChunkRow
{
    public Guid ChunkId { get; set; }
    public required string SourceId { get; set; }
    public int Generation { get; set; }
    public Guid VersionId { get; set; }
    public required RagCollection Collection { get; set; }
    public required string SectionRef { get; set; }
    public required string Title { get; set; }
    public required string Content { get; set; }
    public required string SearchText { get; set; }
    public required string CanonicalUrl { get; set; }
    public DateOnly EffectiveDate { get; set; }
    public required string ContentHash { get; set; }
    public required string ReviewState { get; set; }
    public required string EmbeddingModel { get; set; }
    public required Vector Embedding { get; set; }
    public DateTimeOffset IngestedAt { get; set; }

    /// <summary>The database works it out from the section, the title and the search text.</summary>
    public NpgsqlTsVector SearchWords { get; set; } = null!;
}

/// <summary>One recall with the vector of one model. It is changed in place, because a new generation each day would write thousands of equal rows.</summary>
internal sealed class RagRecallChunkRow
{
    public required string RecallNumber { get; set; }
    public required string SourceId { get; set; }
    public required RecallKind Kind { get; set; }
    public required string Make { get; set; }
    public required string[] Models { get; set; }
    public DateOnly LaunchedOn { get; set; }
    public required string Content { get; set; }
    public required string ContentHash { get; set; }
    public required string EmbeddingModel { get; set; }
    public required HalfVector Embedding { get; set; }
    public DateTimeOffset IngestedAt { get; set; }
}

/// <summary>DVSA's whole recall file, for the recall card (#698). There is one row, and the next file takes its place.</summary>
internal sealed class RecallFileRow
{
    public required string SourceId { get; set; }

    /// <summary>The bytes as they came. PostgreSQL's text refuses some characters, and one of them would stop the load.</summary>
    public required byte[] Content { get; set; }

    public required string ContentHash { get; set; }

    /// <summary>The lines that the card uses.</summary>
    public int LineCount { get; set; }

    /// <summary>The UK day on which we last had these bytes from DVSA.</summary>
    public DateOnly DownloadedOn { get; set; }
}

/// <summary>A vector that we paid for. Texts of ours only, never a person's question.</summary>
internal sealed class RagEmbeddingRow
{
    public required string TextHash { get; set; }
    public required string EmbeddingModel { get; set; }
    public required Vector Embedding { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
}

/// <summary>One look at one source, and what it changed.</summary>
internal sealed class RagIngestionRunRow
{
    public Guid RunId { get; set; }
    public required string SourceId { get; set; }
    public DateTimeOffset StartedAt { get; set; }
    public DateTimeOffset? FinishedAt { get; set; }
    public required RagRunResult Result { get; set; }
    public int Added { get; set; }
    public int Changed { get; set; }
    public int Removed { get; set; }
    public string? Problem { get; set; }
}
