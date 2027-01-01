using System;
using Microsoft.EntityFrameworkCore.Migrations;
using NpgsqlTypes;
using Pgvector;

#nullable disable

namespace Kerbscope.Infrastructure.Persistence.Migrations;

/// <inheritdoc />
public partial class _20270101211214_AddRagTables : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AlterDatabase()
            .Annotation("Npgsql:PostgresExtension:vector", ",,");

        migrationBuilder.CreateTable(
            name: "rag_embedding_cache",
            columns: table => new
            {
                text_hash = table.Column<string>(type: "text", nullable: false),
                embedding_model = table.Column<string>(type: "text", nullable: false),
                embedding = table.Column<Vector>(type: "vector(1536)", nullable: false),
                created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("rag_embedding_cache_pkey", x => new { x.text_hash, x.embedding_model });
            });

        migrationBuilder.CreateTable(
            name: "rag_sources",
            columns: table => new
            {
                source_id = table.Column<string>(type: "text", nullable: false),
                collection = table.Column<string>(type: "text", nullable: false),
                kind = table.Column<string>(type: "text", nullable: false),
                address = table.Column<string>(type: "text", nullable: false),
                licence = table.Column<string>(type: "text", nullable: false),
                state = table.Column<string>(type: "text", nullable: false),
                check_every_days = table.Column<int>(type: "integer", nullable: false),
                live_generation = table.Column<int>(type: "integer", nullable: true),
                last_checked_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                last_changed_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("rag_sources_pkey", x => x.source_id);
                table.CheckConstraint("ck_rag_sources_check_every_days", "check_every_days > 0");
                table.CheckConstraint("ck_rag_sources_collection", "collection IN ('Statutes', 'MotManual', 'Recalls', 'UkRules', 'Playbooks')");
                table.CheckConstraint("ck_rag_sources_licence", "btrim(licence) <> ''");
                table.CheckConstraint("ck_rag_sources_live_generation", "live_generation > 0");
            });

        migrationBuilder.CreateTable(
            name: "rag_document_versions",
            columns: table => new
            {
                version_id = table.Column<Guid>(type: "uuid", nullable: false),
                source_id = table.Column<string>(type: "text", nullable: false),
                content = table.Column<string>(type: "text", nullable: false),
                content_hash = table.Column<string>(type: "text", nullable: false),
                fetched_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("rag_document_versions_pkey", x => x.version_id);
                table.UniqueConstraint("uq_rag_document_versions_source_version", x => new { x.source_id, x.version_id });
                table.ForeignKey(
                    name: "rag_document_versions_source_id_fkey",
                    column: x => x.source_id,
                    principalTable: "rag_sources",
                    principalColumn: "source_id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "rag_ingestion_runs",
            columns: table => new
            {
                run_id = table.Column<Guid>(type: "uuid", nullable: false),
                source_id = table.Column<string>(type: "text", nullable: false),
                started_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                finished_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                result = table.Column<string>(type: "text", nullable: false),
                added = table.Column<int>(type: "integer", nullable: false),
                changed = table.Column<int>(type: "integer", nullable: false),
                removed = table.Column<int>(type: "integer", nullable: false),
                problem = table.Column<string>(type: "text", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("rag_ingestion_runs_pkey", x => x.run_id);
                table.ForeignKey(
                    name: "rag_ingestion_runs_source_id_fkey",
                    column: x => x.source_id,
                    principalTable: "rag_sources",
                    principalColumn: "source_id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "rag_recall_chunks",
            columns: table => new
            {
                recall_number = table.Column<string>(type: "text", nullable: false),
                embedding_model = table.Column<string>(type: "text", nullable: false),
                source_id = table.Column<string>(type: "text", nullable: false),
                make = table.Column<string>(type: "text", nullable: false),
                models = table.Column<string[]>(type: "text[]", nullable: false),
                launched_on = table.Column<DateOnly>(type: "date", nullable: false),
                content = table.Column<string>(type: "text", nullable: false),
                content_hash = table.Column<string>(type: "text", nullable: false),
                embedding = table.Column<HalfVector>(type: "halfvec(1536)", nullable: false),
                ingested_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("rag_recall_chunks_pkey", x => new { x.recall_number, x.embedding_model });
                table.ForeignKey(
                    name: "rag_recall_chunks_source_id_fkey",
                    column: x => x.source_id,
                    principalTable: "rag_sources",
                    principalColumn: "source_id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "rag_chunks",
            columns: table => new
            {
                chunk_id = table.Column<Guid>(type: "uuid", nullable: false),
                source_id = table.Column<string>(type: "text", nullable: false),
                generation = table.Column<int>(type: "integer", nullable: false),
                version_id = table.Column<Guid>(type: "uuid", nullable: false),
                collection = table.Column<string>(type: "text", nullable: false),
                section_ref = table.Column<string>(type: "text", nullable: false),
                title = table.Column<string>(type: "text", nullable: false),
                content = table.Column<string>(type: "text", nullable: false),
                search_text = table.Column<string>(type: "text", nullable: false),
                canonical_url = table.Column<string>(type: "text", nullable: false),
                effective_date = table.Column<DateOnly>(type: "date", nullable: false),
                content_hash = table.Column<string>(type: "text", nullable: false),
                review_state = table.Column<string>(type: "text", nullable: false),
                embedding_model = table.Column<string>(type: "text", nullable: false),
                embedding = table.Column<Vector>(type: "vector(1536)", nullable: false),
                ingested_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                search_words = table.Column<NpgsqlTsVector>(type: "tsvector", nullable: false)
                    .Annotation("Npgsql:TsVectorConfig", "english")
                    .Annotation("Npgsql:TsVectorProperties", new[] { "section_ref", "title", "search_text" })
            },
            constraints: table =>
            {
                table.PrimaryKey("rag_chunks_pkey", x => x.chunk_id);
                table.CheckConstraint("ck_rag_chunks_collection", "collection IN ('Statutes', 'MotManual', 'Recalls', 'UkRules', 'Playbooks')");
                table.CheckConstraint("ck_rag_chunks_generation", "generation > 0");
                table.CheckConstraint("ck_rag_chunks_review_state", "review_state IN ('approved', 'source_changed')");
                table.ForeignKey(
                    name: "rag_chunks_source_id_fkey",
                    column: x => x.source_id,
                    principalTable: "rag_sources",
                    principalColumn: "source_id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "rag_chunks_version_id_fkey",
                    columns: x => new { x.source_id, x.version_id },
                    principalTable: "rag_document_versions",
                    principalColumns: new[] { "source_id", "version_id" },
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateIndex(
            name: "ix_rag_chunks_embedding",
            table: "rag_chunks",
            column: "embedding")
            .Annotation("Npgsql:IndexMethod", "hnsw")
            .Annotation("Npgsql:IndexOperators", new[] { "vector_cosine_ops" });

        migrationBuilder.CreateIndex(
            name: "ix_rag_chunks_search_words",
            table: "rag_chunks",
            column: "search_words")
            .Annotation("Npgsql:IndexMethod", "gin");

        migrationBuilder.CreateIndex(
            name: "ix_rag_chunks_source_version",
            table: "rag_chunks",
            columns: new[] { "source_id", "version_id" });

        migrationBuilder.CreateIndex(
            name: "uq_rag_chunks_source_section_generation",
            table: "rag_chunks",
            columns: new[] { "source_id", "section_ref", "generation" },
            unique: true);

        migrationBuilder.CreateIndex(
            name: "ix_rag_document_versions_source_fetched",
            table: "rag_document_versions",
            columns: new[] { "source_id", "fetched_at" });

        migrationBuilder.CreateIndex(
            name: "ix_rag_ingestion_runs_source_started",
            table: "rag_ingestion_runs",
            columns: new[] { "source_id", "started_at" });

        migrationBuilder.CreateIndex(
            name: "ix_rag_recall_chunks_embedding",
            table: "rag_recall_chunks",
            column: "embedding")
            .Annotation("Npgsql:IndexMethod", "hnsw")
            .Annotation("Npgsql:IndexOperators", new[] { "halfvec_cosine_ops" });

        migrationBuilder.CreateIndex(
            name: "ix_rag_recall_chunks_source",
            table: "rag_recall_chunks",
            column: "source_id");
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(
            name: "rag_chunks");

        migrationBuilder.DropTable(
            name: "rag_embedding_cache");

        migrationBuilder.DropTable(
            name: "rag_ingestion_runs");

        migrationBuilder.DropTable(
            name: "rag_recall_chunks");

        migrationBuilder.DropTable(
            name: "rag_document_versions");

        migrationBuilder.DropTable(
            name: "rag_sources");

        migrationBuilder.AlterDatabase()
            .OldAnnotation("Npgsql:PostgresExtension:vector", ",,");
    }
}
