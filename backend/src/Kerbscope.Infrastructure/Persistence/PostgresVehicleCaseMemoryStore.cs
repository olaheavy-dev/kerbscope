using Kerbscope.Core.Interfaces;
using Kerbscope.Core.Verifiers;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.EntityFrameworkCore.Infrastructure;

namespace Kerbscope.Infrastructure.Persistence;

/// <summary>
/// Durable owner-scoped PostgreSQL implementation of <see cref="IVehicleCaseMemoryStore"/> with Entity Framework Core.
/// Persists saved cars and specialist agent runs across sessions and restarts.
/// </summary>
public sealed class PostgresVehicleCaseMemoryStore : IVehicleCaseMemoryStore, IAsyncDisposable, IDisposable
{
    // A car is checked a few times and not hundreds, so this only stops a list from having no end.
    private const int MostRuns = 200;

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
        var now = DateTimeOffset.UtcNow;

        await using var db = await _database.CreateDbContextAsync(cancellationToken);
        var caseId = Guid.NewGuid();
        // After an outage only a fuller save stays. A row with no checked_on holds no saved car yet: a saved
        // conversation made it. A save that was made without DVSA too is replaced.
        var written = await db.Database.ExecuteSqlAsync(
            $"""
            INSERT INTO vehicle_case_files (
                case_id, owner_id, registration_number, vehicle_source, mot_source,
                make, model, mot_expiry_date, checked_on, created_at, updated_at
            )
            VALUES ({caseId}, {trimmedOwner}, {reg}, {car.VehicleSource}, {car.MotSource},
                {car.Make}, {car.Model}, {car.MotExpiryDate}, {car.CheckedOn}, {now}, {now})
            ON CONFLICT (owner_id, registration_number) DO UPDATE SET
                vehicle_source = EXCLUDED.vehicle_source,
                mot_source = EXCLUDED.mot_source,
                make = EXCLUDED.make,
                model = EXCLUDED.model,
                mot_expiry_date = EXCLUDED.mot_expiry_date,
                checked_on = EXCLUDED.checked_on,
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
            return new SaveCarResult(car with { RegistrationNumber = reg }, KeptEarlier: false);
        }

        var kept = await db.CaseFiles
            .AsNoTracking()
            .Where(row => row.OwnerId == trimmedOwner && row.RegistrationNumber == reg)
            .Select(row => new SavedCar(
                row.RegistrationNumber, row.VehicleSource!, row.MotSource!, row.Make, row.Model,
                row.MotExpiryDate, row.CheckedOn!.Value))
            .SingleAsync(cancellationToken);
        return new SaveCarResult(kept, KeptEarlier: true);
    }

    public async Task AppendAgentRunsAsync(
        IReadOnlyList<VehicleCaseRunRecord> runs,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(runs);
        foreach (var run in runs)
        {
            ArgumentException.ThrowIfNullOrWhiteSpace(run.OwnerId);
        }

        // One list for each column, and unnest turns them back into rows.
        var ids = runs.Select(run => run.RunId).ToArray();
        var owners = runs.Select(run => run.OwnerId.Trim()).ToArray();
        var cars = runs.Select(run => JevVerifiers.NormaliseRegistration(run.RegistrationNumber))
            .Select(reg => string.IsNullOrWhiteSpace(reg) ? "GENERAL" : reg)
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

        var now = DateTimeOffset.UtcNow;

        await using var db = await _database.CreateDbContextAsync(cancellationToken);
        // One statement, so all of it is saved or none. PostgreSQL adds the runs first and then the cars, because
        // nothing reads "car". Each comes in one order, so two saves at once cannot lock each other out. A run that is
        // saved already stays, which "Add" with SaveChanges cannot say.
        await db.Database.ExecuteSqlAsync(
            $"""
            WITH run AS (
                SELECT * FROM unnest({ids}, {owners}, {cars}, {agentIds}, {agentNames}, {intents}, {reasons},
                    {statuses}, {messages}, {summaries}, {approvals}, {letters}, {times})
                AS r(run_id, owner_id, registration_number, agent_id, agent_name, intent, reason_code,
                    status, user_message, summary, requires_human_approval, draft_letter, created_at)
            ), car AS (
                INSERT INTO vehicle_case_files (case_id, owner_id, registration_number, created_at, updated_at)
                SELECT gen_random_uuid(), owner_id, registration_number, min(created_at), {now}
                FROM run
                -- A car moves to the top of the list only for an answer that was not saved before.
                WHERE NOT EXISTS (SELECT 1 FROM vehicle_case_runs AS saved WHERE saved.run_id = run.run_id)
                GROUP BY owner_id, registration_number
                ORDER BY owner_id, registration_number
                ON CONFLICT (owner_id, registration_number) DO UPDATE SET
                    updated_at = GREATEST(vehicle_case_files.updated_at, EXCLUDED.updated_at)
            )
            INSERT INTO vehicle_case_runs (
                run_id, owner_id, registration_number, agent_id, agent_name, intent, reason_code,
                status, user_message, summary, requires_human_approval, draft_letter, created_at
            )
            SELECT * FROM run
            ORDER BY run_id
            ON CONFLICT (run_id) DO NOTHING;
            """,
            cancellationToken);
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
            .Take(MostRuns)
            .ToListAsync(cancellationToken);
        runs.Reverse();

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
            file.CreatedAt,
            file.UpdatedAt,
            [
                .. runs.Select(row => new VehicleCaseRunRecord(
                    row.RunId, row.OwnerId, row.RegistrationNumber, row.AgentId, row.AgentName, row.Intent,
                    row.ReasonCode, row.Status, row.UserMessage, row.Summary, row.RequiresHumanApproval,
                    row.DraftLetter, row.CreatedAt))
            ]);
    }

    public async Task<IReadOnlyList<VehicleCaseSummaryRecord>> ListRecentCasesAsync(
        string ownerId,
        int limit = 25,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(ownerId))
        {
            return [];
        }

        var bounded = Math.Clamp(limit, 1, 50);

        var owner = ownerId.Trim();
        await using var db = await _database.CreateDbContextAsync(cancellationToken);
        // A query of its own inside the select, so the count is a part of the one statement.
        IQueryable<CaseRunRow> allRuns = db.CaseRuns;
        return await db.CaseFiles
            .AsNoTracking()
            .Where(file => file.OwnerId == owner)
            .OrderByDescending(file => file.UpdatedAt)
            .Take(bounded)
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
                file.CheckedOn))
            .ToListAsync(cancellationToken);
    }

    public ValueTask DisposeAsync()
    {
        Dispose();
        return ValueTask.CompletedTask;
    }

    public void Dispose() => KerbscopeDb.Close(_connectionString);
}
