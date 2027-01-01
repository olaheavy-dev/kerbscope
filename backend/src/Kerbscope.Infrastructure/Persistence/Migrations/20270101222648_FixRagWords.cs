using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Kerbscope.Infrastructure.Persistence.Migrations;

/// <inheritdoc />
public partial class _20270101222648_FixRagWords : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<string>(
            name: "kind",
            table: "rag_recall_chunks",
            type: "text",
            nullable: false,
            defaultValue: "");

        migrationBuilder.AddCheckConstraint(
            name: "ck_rag_sources_kind",
            table: "rag_sources",
            sql: "kind IN ('OwnFile', 'GovUkPage', 'Act', 'RecallsFile')");

        migrationBuilder.AddCheckConstraint(
            name: "ck_rag_sources_state",
            table: "rag_sources",
            sql: "state IN ('Watched', 'Stopped')");

        migrationBuilder.AddCheckConstraint(
            name: "ck_rag_recall_chunks_kind",
            table: "rag_recall_chunks",
            sql: "kind IN ('Other', 'Vehicle', 'Motorcycle', 'SpecialVehicle', 'Part', 'TyreOrWheel', 'CommercialTrailer', 'LightTrailer', 'Bicycle')");

        migrationBuilder.AddCheckConstraint(
            name: "ck_rag_ingestion_runs_result",
            table: "rag_ingestion_runs",
            sql: "result IN ('Running', 'Unchanged', 'Published', 'Failed')");
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropCheckConstraint(
            name: "ck_rag_sources_kind",
            table: "rag_sources");

        migrationBuilder.DropCheckConstraint(
            name: "ck_rag_sources_state",
            table: "rag_sources");

        migrationBuilder.DropCheckConstraint(
            name: "ck_rag_recall_chunks_kind",
            table: "rag_recall_chunks");

        migrationBuilder.DropCheckConstraint(
            name: "ck_rag_ingestion_runs_result",
            table: "rag_ingestion_runs");

        migrationBuilder.DropColumn(
            name: "kind",
            table: "rag_recall_chunks");
    }
}
