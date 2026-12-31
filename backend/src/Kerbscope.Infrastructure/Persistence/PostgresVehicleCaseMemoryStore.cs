using Kerbscope.Core.Interfaces;
using Kerbscope.Core.Models;
using Kerbscope.Core.Verifiers;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Storage;

namespace Kerbscope.Infrastructure.Persistence;

/// <summary>
/// Durable owner-scoped PostgreSQL implementation of <see cref="IVehicleCaseMemoryStore"/> with Entity Framework Core.
/// Persists saved cars and specialist agent runs across sessions and restarts.
/// </summary>
public sealed class PostgresVehicleCaseMemoryStore : IVehicleCaseMemoryStore, IAsyncDisposable, IDisposable
{
    // The first number of the two that name a person's lock. The lock of migrate uses one long number, and
    // PostgreSQL keeps the two kinds apart, so they can never be the same lock.
    private const int OwnerLocks = 1;

    private readonly string _connectionString;
    private readonly PooledDbContextFactory<KerbscopeDbContext> _database;

    public PostgresVehicleCaseMemoryStore(string connectionString, params IInterceptor[] interceptors)
    {
        if (string.IsNullOrWhiteSpace(connectionString))
        {
            throw new ArgumentException("A PostgreSQL connection string is required.", nameof(connectionString));
        }

        _connectionString = connectionString;
        _database = KerbscopeDb.Factory(connectionString, interceptors);
    }

    public string StorageMode => "postgres";

    public TimeProvider Clock { get; init; } = TimeProvider.System;
    public SavedLimits Limits { get; init; } = new();

    public async Task<SaveCarResult> SaveCarAsync(
        string ownerId,
        SavedCar car,
        bool keepSavedCheck = false,
        CancellationToken cancellationToken = default)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(ownerId);
        ArgumentNullException.ThrowIfNull(car);
        var trimmedOwner = ownerId.Trim();
        var reg = JevVerifiers.NormaliseRegistration(car.RegistrationNumber);
        var now = Clock.GetUtcNow();

        await using var db = await _database.CreateDbContextAsync(cancellationToken);
        await using var transaction = await LockAsync(db, trimmedOwner, cancellationToken);
        var caseId = Guid.NewGuid();
        var (code, items) = (car.ShortAnswer?.Code, car.ShortAnswer?.Count);
        // After an outage only a fuller save stays. A row with no checked_on holds no saved car yet: a saved
        // conversation made it. A save that was made without DVSA too is replaced.
        var written = await db.Database.ExecuteSqlAsync(
            $"""
            INSERT INTO vehicle_case_files (
                case_id, owner_id, registration_number, vehicle_source, mot_source,
                make, model, mot_expiry_date, checked_on, colour, body_archetype,
                short_answer, short_answer_count, created_at, updated_at
            )
            SELECT {caseId}, {trimmedOwner}, {reg}, {car.VehicleSource}, {car.MotSource},
                {car.Make}, {car.Model}, {car.MotExpiryDate}, {car.CheckedOn}, {car.Colour}, {car.BodyArchetype},
                {code}, {items}, {now}, {now}
            -- A car that is saved already can always be saved again.
            WHERE EXISTS (
                    SELECT 1 FROM vehicle_case_files AS same
                    WHERE same.owner_id = {trimmedOwner} AND same.registration_number = {reg} AND same.checked_on IS NOT NULL)
                OR {Limits.Cars} > (
                    SELECT count(*) FROM vehicle_case_files AS saved
                    WHERE saved.owner_id = {trimmedOwner} AND saved.checked_on IS NOT NULL)
            ON CONFLICT (owner_id, registration_number) DO UPDATE SET
                vehicle_source = EXCLUDED.vehicle_source,
                mot_source = EXCLUDED.mot_source,
                make = EXCLUDED.make,
                model = EXCLUDED.model,
                mot_expiry_date = EXCLUDED.mot_expiry_date,
                checked_on = EXCLUDED.checked_on,
                colour = EXCLUDED.colour,
                body_archetype = EXCLUDED.body_archetype,
                -- Also when this save has none: the earlier answer is about the earlier check.
                short_answer = EXCLUDED.short_answer,
                short_answer_count = EXCLUDED.short_answer_count,
                -- A row from the last release holds the full records, which a saved car no longer keeps.
                latest_vehicle_json = NULL,
                latest_verification_json = NULL,
                updated_at = EXCLUDED.updated_at
            WHERE NOT {keepSavedCheck} OR vehicle_case_files.checked_on IS NULL
                OR vehicle_case_files.mot_source = 'unavailable';
            """,
            cancellationToken);
        if (written > 0)
        {
            await transaction.CommitAsync(cancellationToken);
            return new SaveCarResult(car with { RegistrationNumber = reg }, KeptEarlier: false);
        }

        // Nothing was written: an earlier save stays, or there is none and the person has the most cars already.
        var kept = await db.CaseFiles
            .AsNoTracking()
            .Where(row => row.OwnerId == trimmedOwner && row.RegistrationNumber == reg && row.CheckedOn != null)
            .Select(row => new SavedCar(
                row.RegistrationNumber, row.VehicleSource!, row.MotSource!, row.Make, row.Model,
                row.MotExpiryDate, row.CheckedOn!.Value, row.Colour, row.BodyArchetype,
                row.ShortAnswer == null ? null : new ShortAnswer(row.ShortAnswer, row.ShortAnswerCount)))
            .SingleOrDefaultAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return new SaveCarResult(kept, KeptEarlier: kept is not null);
    }

    public async Task<SaveConversationResult> SaveConversationAsync(
        Guid conversationId,
        IReadOnlyList<VehicleCaseRunRecord> runs,
        CancellationToken cancellationToken = default)
    {
        if (SavedCases.OwnerOf(conversationId, runs) is not { } owner)
        {
            return SaveConversationResult.Saved;
        }

        // One list for each column, and unnest turns them back into rows.
        var ids = runs.Select(run => run.RunId).ToArray();
        var cars = runs.Select(run => JevVerifiers.NormaliseRegistration(run.RegistrationNumber))
            .Select(reg => string.IsNullOrWhiteSpace(reg) ? SavedCases.NoCar : reg)
            .ToArray();
        var agentIds = runs.Select(run => run.AgentId).ToArray();
        var agentNames = runs.Select(run => run.AgentName).ToArray();
        var intents = runs.Select(run => run.Intent).ToArray();
        var reasons = runs.Select(run => run.ReasonCode).ToArray();
        var statuses = runs.Select(run => run.Status).ToArray();
        var messages = runs.Select(run => run.UserMessage).ToArray();
        var summaries = runs.Select(run => run.Summary).ToArray();
        var approvals = runs.Select(run => run.RequiresHumanApproval).ToArray();
        var letters = runs.Select(run => run.DraftLetter).ToArray();
        var times = runs.Select(run => run.CreatedAt).ToArray();

        var now = Clock.GetUtcNow();

        await using var db = await _database.CreateDbContextAsync(cancellationToken);
        await using var transaction = await LockAsync(db, owner, cancellationToken);
        // One statement, so all of it is saved or none, and the counts are those of this moment: the person's lock
        // makes two saves take turns. A run that is saved already stays, which "Add" with SaveChanges cannot say.
        // Not composed with LINQ, so EF sends it as it is: an INSERT cannot be a part of another query.
        var results = await db.Database.SqlQuery<int>(
                $"""
                WITH run AS (
                    SELECT * FROM unnest({ids}, {cars}, {agentIds}, {agentNames}, {intents}, {reasons},
                        {statuses}, {messages}, {summaries}, {approvals}, {letters}, {times})
                    AS r(run_id, registration_number, agent_id, agent_name, intent, reason_code,
                        status, user_message, summary, requires_human_approval, draft_letter, created_at)
                ), fresh AS (
                    SELECT * FROM run
                    WHERE NOT EXISTS (SELECT 1 FROM vehicle_case_runs AS saved WHERE saved.run_id = run.run_id)
                ), kept AS (
                    SELECT count(DISTINCT conversation_id) AS conversations,
                        count(*) FILTER (WHERE conversation_id = {conversationId}) AS answers
                    FROM vehicle_case_runs WHERE owner_id = {owner}
                ), decision AS (
                    SELECT CASE
                        WHEN added = 0 THEN {(int)SaveConversationResult.Saved}
                        WHEN answers = 0 AND conversations >= {Limits.Conversations} THEN {(int)SaveConversationResult.TooManyConversations}
                        WHEN answers + added > {Limits.AnswersInAConversation} THEN {(int)SaveConversationResult.TooManyAnswers}
                        ELSE {(int)SaveConversationResult.Saved}
                    END AS result
                    FROM kept, (SELECT count(DISTINCT run_id) AS added FROM fresh) AS new_answers
                ), car AS (
                    INSERT INTO vehicle_case_files (case_id, owner_id, registration_number, created_at, updated_at)
                    -- A car moves to the top of the list only for an answer that was not saved before.
                    SELECT gen_random_uuid(), {owner}, registration_number, min(created_at), {now}
                    FROM fresh, decision
                    WHERE result = {(int)SaveConversationResult.Saved}
                    GROUP BY registration_number
                    ON CONFLICT (owner_id, registration_number) DO UPDATE SET
                        updated_at = GREATEST(vehicle_case_files.updated_at, EXCLUDED.updated_at)
                ), answer AS (
                    INSERT INTO vehicle_case_runs (
                        run_id, owner_id, registration_number, conversation_id, agent_id, agent_name, intent, reason_code,
                        status, user_message, summary, requires_human_approval, draft_letter, created_at
                    )
                    SELECT run_id, {owner}, registration_number, {conversationId}, agent_id, agent_name, intent, reason_code,
                        status, user_message, summary, requires_human_approval, draft_letter, created_at
                    FROM fresh, decision
                    WHERE result = {(int)SaveConversationResult.Saved}
                    ON CONFLICT (run_id) DO NOTHING
                )
                SELECT result AS "Value" FROM decision
                """)
            .ToListAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return (SaveConversationResult)results[0];
    }

    public async Task DeleteCarAsync(string ownerId, string registrationNumber, CancellationToken cancellationToken = default)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(ownerId);
        var owner = ownerId.Trim();
        var reg = JevVerifiers.NormaliseRegistration(registrationNumber);

        await using var db = await _database.CreateDbContextAsync(cancellationToken);
        await using var transaction = await LockAsync(db, owner, cancellationToken);
        // Its runs go with it, by the foreign key.
        await db.CaseFiles
            .Where(row => row.OwnerId == owner && row.RegistrationNumber == reg)
            .ExecuteDeleteAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
    }

    public async Task DeleteConversationAsync(string ownerId, Guid conversationId, CancellationToken cancellationToken = default)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(ownerId);
        var owner = ownerId.Trim();

        await using var db = await _database.CreateDbContextAsync(cancellationToken);
        await using var transaction = await LockAsync(db, owner, cancellationToken);
        // First the rows that only this conversation holds, for its cars and for the answers with no car. Their answers
        // go with them, by the foreign key. A car saved before #562 has the full records and no day of a check.
        IQueryable<CaseRunRow> runs = db.CaseRuns;
        await db.CaseFiles
            .Where(file => file.OwnerId == owner
                && file.CheckedOn == null && file.LatestVehicleJson == null && file.LatestVerificationJson == null
                && runs.Any(run => run.OwnerId == file.OwnerId && run.RegistrationNumber == file.RegistrationNumber
                    && run.ConversationId == conversationId)
                && !runs.Any(run => run.OwnerId == file.OwnerId && run.RegistrationNumber == file.RegistrationNumber
                    && run.ConversationId != conversationId))
            .ExecuteDeleteAsync(cancellationToken);
        // Then its answers in the rows that stay.
        await runs
            .Where(run => run.OwnerId == owner && run.ConversationId == conversationId)
            .ExecuteDeleteAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
    }

    public async Task DeleteAllAsync(string ownerId, CancellationToken cancellationToken = default)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(ownerId);
        var owner = ownerId.Trim();

        await using var db = await _database.CreateDbContextAsync(cancellationToken);
        await using var transaction = await LockAsync(db, owner, cancellationToken);
        await db.CaseFiles.Where(row => row.OwnerId == owner).ExecuteDeleteAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
    }

    /// <summary>
    /// Every write of a person's saved records starts here, so a save and a delete take turns and the later one wins.
    /// The lock ends with the transaction. It is taken before the write, which then sees all that an earlier one did.
    /// </summary>
    private static async Task<IDbContextTransaction> LockAsync(
        KerbscopeDbContext db, string owner, CancellationToken cancellationToken)
    {
        var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        await db.Database.ExecuteSqlAsync(
            $"SELECT pg_advisory_xact_lock({OwnerLocks}, hashtext({owner}))", cancellationToken);
        return transaction;
    }

    public async Task<VehicleCaseFileRecord?> GetCaseAsync(
        string ownerId,
        string registrationNumber,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(ownerId))
        {
            return null;
        }

        var reg = JevVerifiers.NormaliseRegistration(registrationNumber);
        if (string.IsNullOrWhiteSpace(reg))
        {
            return null;
        }

        await using var db = await _database.CreateDbContextAsync(cancellationToken);
        return await ReadCaseAsync(db, ownerId.Trim(), reg, cancellationToken);
    }

    private static async Task<VehicleCaseFileRecord?> ReadCaseAsync(
        KerbscopeDbContext db,
        string ownerId,
        string reg,
        CancellationToken cancellationToken)
    {
        var file = await db.CaseFiles
            .AsNoTracking()
            .FirstOrDefaultAsync(row => row.OwnerId == ownerId && row.RegistrationNumber == reg, cancellationToken);
        if (file is null)
        {
            return null;
        }

        // The newest ones, and then the oldest first, as before.
        var runs = await db.CaseRuns
            .AsNoTracking()
            .Where(row => row.OwnerId == ownerId && row.RegistrationNumber == reg)
            .OrderByDescending(row => row.CreatedAt)
            .Take(VehicleCaseFileRecord.MostRuns)
            .ToListAsync(cancellationToken);
        runs.Reverse();
        // Only a full read can have left some out, so only then are they counted.
        var count = runs.Count < VehicleCaseFileRecord.MostRuns
            ? runs.Count
            : await db.CaseRuns.CountAsync(row => row.OwnerId == ownerId && row.RegistrationNumber == reg, cancellationToken);

        return new VehicleCaseFileRecord(
            file.CaseId,
            file.OwnerId,
            file.RegistrationNumber,
            file.VehicleSource,
            file.MotSource,
            file.Make,
            file.Model,
            file.MotExpiryDate,
            file.CheckedOn,
            file.Colour,
            file.BodyArchetype,
            file.ShortAnswer is null ? null : new ShortAnswer(file.ShortAnswer, file.ShortAnswerCount),
            file.CreatedAt,
            file.UpdatedAt,
            [
                .. runs.Select(row => new VehicleCaseRunRecord(
                    row.RunId, row.OwnerId, row.RegistrationNumber, row.AgentId, row.AgentName, row.Intent,
                    row.ReasonCode, row.Status, row.UserMessage, row.Summary, row.RequiresHumanApproval,
                    row.DraftLetter, row.CreatedAt)
                {
                    ConversationId = row.ConversationId
                })
            ])
        {
            RunCount = count
        };
    }

    public async Task<SavedCases> ListSavedAsync(string ownerId, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(ownerId))
        {
            return new SavedCases([], HasMore: false, AnswersWithNoCar: 0);
        }

        var owner = ownerId.Trim();
        await using var db = await _database.CreateDbContextAsync(cancellationToken);
        // A query of its own inside the select, so the count is a part of the one statement.
        IQueryable<CaseRunRow> allRuns = db.CaseRuns;
        var files = db.CaseFiles
            .AsNoTracking()
            .Where(file => file.OwnerId == owner && file.RegistrationNumber != SavedCases.NoCar);
        // Every saved car: nobody can have more than the highest setting, whatever it is now.
        var saved = files
            .Where(file => file.CheckedOn != null)
            .OrderByDescending(file => file.UpdatedAt)
            .Take(SavedLimits.Highest);
        // One more than the list holds says whether some are left out.
        var onlyTalkedAbout = files
            .Where(file => file.CheckedOn == null)
            .OrderByDescending(file => file.UpdatedAt)
            .Take(Limits.Conversations + 1);
        var cars = await saved.Concat(onlyTalkedAbout)
            .Select(file => new VehicleCaseSummaryRecord(
                file.CaseId,
                file.OwnerId,
                file.RegistrationNumber,
                file.VehicleSource,
                file.MotSource,
                allRuns.Count(run => run.OwnerId == file.OwnerId && run.RegistrationNumber == file.RegistrationNumber),
                file.UpdatedAt,
                file.Make,
                file.Model,
                file.MotExpiryDate,
                file.CheckedOn,
                file.Colour,
                file.BodyArchetype,
                file.ShortAnswer == null ? null : new ShortAnswer(file.ShortAnswer, file.ShortAnswerCount)))
            .ToListAsync(cancellationToken);
        var withNoCar = await db.CaseRuns
            .CountAsync(run => run.OwnerId == owner && run.RegistrationNumber == SavedCases.NoCar, cancellationToken);

        return SavedCases.Of(cars, Limits, withNoCar);
    }

    public ValueTask DisposeAsync()
    {
        Dispose();
        return ValueTask.CompletedTask;
    }

    public void Dispose() => KerbscopeDb.Close(_connectionString);
}
