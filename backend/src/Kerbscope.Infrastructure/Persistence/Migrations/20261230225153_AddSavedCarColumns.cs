using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Kerbscope.Infrastructure.Persistence.Migrations;

/// <inheritdoc />
public partial class _20261230225153_AddSavedCarColumns : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<DateOnly>(
            name: "checked_on",
            table: "vehicle_case_files",
            type: "date",
            nullable: true);

        migrationBuilder.AddColumn<string>(
            name: "make",
            table: "vehicle_case_files",
            type: "text",
            nullable: true);

        migrationBuilder.AddColumn<string>(
            name: "model",
            table: "vehicle_case_files",
            type: "text",
            nullable: true);

        migrationBuilder.AddColumn<DateOnly>(
            name: "mot_expiry_date",
            table: "vehicle_case_files",
            type: "date",
            nullable: true);

        migrationBuilder.AddColumn<string>(
            name: "short_answer",
            table: "vehicle_case_files",
            type: "text",
            nullable: true);
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropColumn(
            name: "checked_on",
            table: "vehicle_case_files");

        migrationBuilder.DropColumn(
            name: "make",
            table: "vehicle_case_files");

        migrationBuilder.DropColumn(
            name: "model",
            table: "vehicle_case_files");

        migrationBuilder.DropColumn(
            name: "mot_expiry_date",
            table: "vehicle_case_files");

        migrationBuilder.DropColumn(
            name: "short_answer",
            table: "vehicle_case_files");
    }
}
