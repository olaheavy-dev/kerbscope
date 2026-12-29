using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Kerbscope.Infrastructure.Persistence.Migrations;

/// <inheritdoc />
public partial class _20261229014945_InitialCreate : Migration
{
    /// <summary>
    /// Written by hand, the only migration that is. Its tables were once made when first used, so it takes over
    /// any of them that are there, with every row, and makes the rest. "migrate" checks their columns afterwards.
    /// </summary>
    protected override void Up(MigrationBuilder migrationBuilder) =>
        migrationBuilder.Sql(
            """
            CREATE TABLE IF NOT EXISTS ai_spend_days (
                day date NOT NULL,
                spent_pounds numeric(14, 8) NOT NULL,
                held_pounds numeric(14, 8) NOT NULL,
                CONSTRAINT ai_spend_days_pkey PRIMARY KEY (day)
            );
            CREATE TABLE IF NOT EXISTS answer_ratings (
                id uuid NOT NULL,
                topic text NOT NULL,
                fact_ids text[] NOT NULL,
                is_helpful boolean NOT NULL,
                reasons text[] NOT NULL,
                rated_on date NOT NULL,
                CONSTRAINT answer_ratings_pkey PRIMARY KEY (id)
            );
            CREATE TABLE IF NOT EXISTS answer_rating_days (
                day date NOT NULL,
                new_ratings integer NOT NULL,
                CONSTRAINT answer_rating_days_pkey PRIMARY KEY (day)
            );
            CREATE TABLE IF NOT EXISTS vehicle_case_files (
                case_id uuid NOT NULL,
                owner_id text NOT NULL,
                registration_number text NOT NULL,
                vehicle_source text NULL,
                mot_source text NULL,
                latest_vehicle_json text NULL,
                latest_verification_json text NULL,
                created_at timestamp with time zone NOT NULL,
                updated_at timestamp with time zone NOT NULL,
                CONSTRAINT vehicle_case_files_pkey PRIMARY KEY (owner_id, registration_number)
            );
            CREATE TABLE IF NOT EXISTS vehicle_case_runs (
                run_id uuid NOT NULL,
                owner_id text NOT NULL,
                registration_number text NOT NULL,
                agent_id text NOT NULL,
                agent_name text NOT NULL,
                intent text NOT NULL,
                reason_code text NOT NULL,
                status text NOT NULL,
                user_message text NOT NULL,
                summary text NOT NULL,
                requires_human_approval boolean NOT NULL,
                draft_letter text NULL,
                created_at timestamp with time zone NOT NULL,
                CONSTRAINT vehicle_case_runs_pkey PRIMARY KEY (run_id),
                CONSTRAINT vehicle_case_runs_owner_id_registration_number_fkey
                    FOREIGN KEY (owner_id, registration_number)
                    REFERENCES vehicle_case_files (owner_id, registration_number) ON DELETE CASCADE
            );
            CREATE INDEX IF NOT EXISTS ix_vehicle_case_runs_owner_reg_created
                ON vehicle_case_runs (owner_id, registration_number, created_at);
            """);

    /// <summary>Going back would delete every row, so it is not offered.</summary>
    protected override void Down(MigrationBuilder migrationBuilder) =>
        throw new NotSupportedException("The first migration cannot be undone: it would delete every table.");
}
