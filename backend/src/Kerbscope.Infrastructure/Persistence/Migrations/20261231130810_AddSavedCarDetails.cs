using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Kerbscope.Infrastructure.Persistence.Migrations;

/// <inheritdoc />
public partial class _20261231130810_AddSavedCarDetails : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<Guid>(
            name: "conversation_id",
            table: "vehicle_case_runs",
            type: "uuid",
            nullable: true);

        migrationBuilder.AddColumn<string>(
            name: "body_archetype",
            table: "vehicle_case_files",
            type: "text",
            nullable: true);

        migrationBuilder.AddColumn<string>(
            name: "colour",
            table: "vehicle_case_files",
            type: "text",
            nullable: true);

        migrationBuilder.AddColumn<int>(
            name: "short_answer_count",
            table: "vehicle_case_files",
            type: "integer",
            nullable: true);

        migrationBuilder.CreateIndex(
            name: "ix_vehicle_case_runs_owner_conversation",
            table: "vehicle_case_runs",
            columns: new[] { "owner_id", "conversation_id" });
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropIndex(
            name: "ix_vehicle_case_runs_owner_conversation",
            table: "vehicle_case_runs");

        migrationBuilder.DropColumn(
            name: "conversation_id",
            table: "vehicle_case_runs");

        migrationBuilder.DropColumn(
            name: "body_archetype",
            table: "vehicle_case_files");

        migrationBuilder.DropColumn(
            name: "colour",
            table: "vehicle_case_files");

        migrationBuilder.DropColumn(
            name: "short_answer_count",
            table: "vehicle_case_files");
    }
}
