using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Kerbscope.Infrastructure.Persistence.Migrations;

/// <inheritdoc />
public partial class _20270102010109_AddRecallFiles : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "recall_files",
            columns: table => new
            {
                source_id = table.Column<string>(type: "text", nullable: false),
                content = table.Column<byte[]>(type: "bytea", nullable: false),
                content_hash = table.Column<string>(type: "text", nullable: false),
                line_count = table.Column<int>(type: "integer", nullable: false),
                downloaded_on = table.Column<DateOnly>(type: "date", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("recall_files_pkey", x => x.source_id);
                table.ForeignKey(
                    name: "recall_files_source_id_fkey",
                    column: x => x.source_id,
                    principalTable: "rag_sources",
                    principalColumn: "source_id",
                    onDelete: ReferentialAction.Restrict);
            });
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(
            name: "recall_files");
    }
}
