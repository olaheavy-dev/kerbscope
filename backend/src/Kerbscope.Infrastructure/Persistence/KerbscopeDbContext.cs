using Microsoft.EntityFrameworkCore;

namespace Kerbscope.Infrastructure.Persistence;

/// <summary>
/// Every table of the PostgreSQL stores (#256). Names, types and constraint names are those of the tables made
/// before there were migrations, so an old database and a new one are the same.
/// </summary>
public sealed class KerbscopeDbContext(DbContextOptions<KerbscopeDbContext> options) : DbContext(options)
{
    internal DbSet<AiSpendDayRow> AiSpendDays => Set<AiSpendDayRow>();
    internal DbSet<AnswerRatingRow> AnswerRatings => Set<AnswerRatingRow>();
    internal DbSet<AnswerRatingDayRow> AnswerRatingDays => Set<AnswerRatingDayRow>();
    internal DbSet<CaseFileRow> CaseFiles => Set<CaseFileRow>();
    internal DbSet<CaseRunRow> CaseRuns => Set<CaseRunRow>();

    internal DbSet<RagSourceRow> RagSources => Set<RagSourceRow>();
    internal DbSet<RagDocumentVersionRow> RagDocumentVersions => Set<RagDocumentVersionRow>();
    internal DbSet<RagChunkRow> RagChunks => Set<RagChunkRow>();
    internal DbSet<RagRecallChunkRow> RagRecallChunks => Set<RagRecallChunkRow>();
    internal DbSet<RecallFileRow> RecallFiles => Set<RecallFileRow>();
    internal DbSet<RagEmbeddingRow> RagEmbeddings => Set<RagEmbeddingRow>();
    internal DbSet<RagIngestionRunRow> RagIngestionRuns => Set<RagIngestionRunRow>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        RagTables.Add(modelBuilder);

        modelBuilder.Entity<AiSpendDayRow>(table =>
        {
            table.ToTable("ai_spend_days");
            table.HasKey(row => row.Day).HasName("ai_spend_days_pkey");
            table.Property(row => row.Day).HasColumnName("day");
            table.Property(row => row.SpentPounds).HasColumnName("spent_pounds").HasPrecision(14, 8);
            table.Property(row => row.HeldPounds).HasColumnName("held_pounds").HasPrecision(14, 8);
        });

        modelBuilder.Entity<AnswerRatingRow>(table =>
        {
            table.ToTable("answer_ratings");
            table.HasKey(row => row.Id).HasName("answer_ratings_pkey");
            table.Property(row => row.Id).HasColumnName("id").ValueGeneratedNever();
            table.Property(row => row.Topic).HasColumnName("topic");
            table.Property(row => row.FactIds).HasColumnName("fact_ids");
            table.Property(row => row.IsHelpful).HasColumnName("is_helpful");
            table.Property(row => row.Reasons).HasColumnName("reasons");
            table.Property(row => row.RatedOn).HasColumnName("rated_on");
        });

        modelBuilder.Entity<AnswerRatingDayRow>(table =>
        {
            table.ToTable("answer_rating_days");
            table.HasKey(row => row.Day).HasName("answer_rating_days_pkey");
            table.Property(row => row.Day).HasColumnName("day");
            table.Property(row => row.NewRatings).HasColumnName("new_ratings");
        });

        modelBuilder.Entity<CaseFileRow>(table =>
        {
            table.ToTable("vehicle_case_files");
            table.HasKey(row => new { row.OwnerId, row.RegistrationNumber }).HasName("vehicle_case_files_pkey");
            table.Property(row => row.CaseId).HasColumnName("case_id");
            table.Property(row => row.OwnerId).HasColumnName("owner_id");
            table.Property(row => row.RegistrationNumber).HasColumnName("registration_number");
            table.Property(row => row.VehicleSource).HasColumnName("vehicle_source");
            table.Property(row => row.MotSource).HasColumnName("mot_source");
            table.Property(row => row.LatestVehicleJson).HasColumnName("latest_vehicle_json");
            table.Property(row => row.LatestVerificationJson).HasColumnName("latest_verification_json");
            table.Property(row => row.Make).HasColumnName("make");
            table.Property(row => row.Model).HasColumnName("model");
            table.Property(row => row.Colour).HasColumnName("colour");
            table.Property(row => row.BodyArchetype).HasColumnName("body_archetype");
            table.Property(row => row.ShortAnswer).HasColumnName("short_answer");
            table.Property(row => row.ShortAnswerCount).HasColumnName("short_answer_count");
            table.Property(row => row.MotExpiryDate).HasColumnName("mot_expiry_date");
            table.Property(row => row.CheckedOn).HasColumnName("checked_on");
            table.Property(row => row.CreatedAt).HasColumnName("created_at");
            table.Property(row => row.UpdatedAt).HasColumnName("updated_at");
        });

        modelBuilder.Entity<CaseRunRow>(table =>
        {
            table.ToTable("vehicle_case_runs");
            table.HasKey(row => row.RunId).HasName("vehicle_case_runs_pkey");
            table.Property(row => row.RunId).HasColumnName("run_id").ValueGeneratedNever();
            table.Property(row => row.OwnerId).HasColumnName("owner_id");
            table.Property(row => row.RegistrationNumber).HasColumnName("registration_number");
            table.Property(row => row.ConversationId).HasColumnName("conversation_id");
            table.Property(row => row.AgentId).HasColumnName("agent_id");
            table.Property(row => row.AgentName).HasColumnName("agent_name");
            table.Property(row => row.Intent).HasColumnName("intent");
            table.Property(row => row.ReasonCode).HasColumnName("reason_code");
            table.Property(row => row.Status).HasColumnName("status");
            table.Property(row => row.UserMessage).HasColumnName("user_message");
            table.Property(row => row.Summary).HasColumnName("summary");
            table.Property(row => row.RequiresHumanApproval).HasColumnName("requires_human_approval");
            table.Property(row => row.DraftLetter).HasColumnName("draft_letter");
            table.Property(row => row.CreatedAt).HasColumnName("created_at");
            table.HasOne<CaseFileRow>()
                .WithMany()
                .HasForeignKey(row => new { row.OwnerId, row.RegistrationNumber })
                .OnDelete(DeleteBehavior.Cascade)
                .HasConstraintName("vehicle_case_runs_owner_id_registration_number_fkey");
            // It begins with the foreign key's columns, so EF adds no index of its own for that key.
            table.HasIndex(row => new { row.OwnerId, row.RegistrationNumber, row.CreatedAt })
                .HasDatabaseName("ix_vehicle_case_runs_owner_reg_created");
            // Each save counts the person's conversations, and this index alone answers that.
            table.HasIndex(row => new { row.OwnerId, row.ConversationId })
                .HasDatabaseName("ix_vehicle_case_runs_owner_conversation");
        });
    }
}

internal sealed class AiSpendDayRow
{
    public DateOnly Day { get; set; }
    public decimal SpentPounds { get; set; }
    public decimal HeldPounds { get; set; }
}

internal sealed class AnswerRatingRow
{
    public Guid Id { get; set; }
    public required string Topic { get; set; }
    public required string[] FactIds { get; set; }
    public bool IsHelpful { get; set; }
    public required string[] Reasons { get; set; }
    public DateOnly RatedOn { get; set; }
}

internal sealed class AnswerRatingDayRow
{
    public DateOnly Day { get; set; }
    public int NewRatings { get; set; }
}

internal sealed class CaseFileRow
{
    public Guid CaseId { get; set; }
    public required string OwnerId { get; set; }
    public required string RegistrationNumber { get; set; }
    public string? VehicleSource { get; set; }
    public string? MotSource { get; set; }
    // No longer read, and a save empties them. The last release still uses them, so a later one removes them.
    public string? LatestVehicleJson { get; set; }
    public string? LatestVerificationJson { get; set; }
    public string? Make { get; set; }
    public string? Model { get; set; }
    public string? Colour { get; set; }
    public string? BodyArchetype { get; set; }
    /// <summary>The code of our short answer, not its words (Kerbscope.Core.Models.ShortAnswer).</summary>
    public string? ShortAnswer { get; set; }
    public int? ShortAnswerCount { get; set; }
    public DateOnly? MotExpiryDate { get; set; }
    public DateOnly? CheckedOn { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
}

internal sealed class CaseRunRow
{
    public Guid RunId { get; set; }
    public required string OwnerId { get; set; }
    public required string RegistrationNumber { get; set; }
    /// <summary>Empty in a row from before conversations had an id (#584).</summary>
    public Guid? ConversationId { get; set; }
    public required string AgentId { get; set; }
    public required string AgentName { get; set; }
    public required string Intent { get; set; }
    public required string ReasonCode { get; set; }
    public required string Status { get; set; }
    public required string UserMessage { get; set; }
    public required string Summary { get; set; }
    public bool RequiresHumanApproval { get; set; }
    public string? DraftLetter { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
}
