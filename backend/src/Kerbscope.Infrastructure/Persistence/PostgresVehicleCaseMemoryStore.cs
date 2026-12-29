using Kerbscope.Core.Interfaces;
using Kerbscope.Core.Verifiers;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.EntityFrameworkCore.Infrastructure;

namespace Kerbscope.Infrastructure.Persistence;

/// <summary>
/// Durable owner-scoped PostgreSQL implementation of <see cref="IVehicleCaseMemoryStore"/> with Entity Framework Core.
/// Persists Vehicle Case File snapshots and specialist agent runs across sessions and restarts.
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

    public async Task<VehicleCaseFileRecord> UpsertAuditSnapshotAsync(
        string ownerId,
        string registrationNumber,
        string vehicleSource,
        string motSource,
        string vehicleJson,
        string verificationJson,
        bool keepSavedCheck = false,
        CancellationToken cancellationToken = default)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(ownerId);
        var trimmedOwner = ownerId.Trim();
        var reg = JevVerifiers.NormaliseRegistration(registrationNumber);
        var now = DateTimeOffset.UtcNow;

        await using var db = await _database.CreateDbContextAsync(cancellationToken);
        var caseId = Guid.NewGuid();
        await db.Database.ExecuteSqlAsync(
            $"""
            INSERT INTO vehicle_case_files (
                case_id, owner_id, registration_number, vehicle_source, mot_source,
                latest_vehicle_json, latest_verification_json, created_at, updated_at
            )
            VALUES ({caseId}, {trimmedOwner}, {reg}, {vehicleSource}, {motSource}, {vehicleJson}, {verificationJson}, {now}, {now})
            ON CONFLICT (owner_id, registration_number) DO UPDATE SET
                vehicle_source = EXCLUDED.vehicle_source,
                mot_source = EXCLUDED.mot_source,
                latest_vehicle_json = EXCLUDED.latest_vehicle_json,
                latest_verification_json = EXCLUDED.latest_verification_json,
                updated_at = EXCLUDED.updated_at
            WHERE NOT {keepSavedCheck} OR vehicle_case_files.latest_verification_json IS NULL;
            """,
            cancellationToken);

        return (await ReadCaseAsync(db, trimmedOwner, reg, cancellationToken))!;
    }

    public async Task AppendAgentRunAsync(
        VehicleCaseRunRecord run,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(run);
        ArgumentException.ThrowIfNullOrWhiteSpace(run.OwnerId);

        var trimmedOwner = run.OwnerId.Trim();
        var reg = JevVerifiers.NormaliseRegistration(run.RegistrationNumber);
        var keyReg = string.IsNullOrWhiteSpace(reg) ? "GENERAL" : reg;

        await using var db = await _database.CreateDbContextAsync(cancellationToken);
        await using var tx = await db.Database.BeginTransactionAsync(cancellationToken);

        var caseId = Guid.NewGuid();
        await db.Database.ExecuteSqlAsync(
            $"""
            INSERT INTO vehicle_case_files (
                case_id, owner_id, registration_number, created_at, updated_at
            )
            VALUES ({caseId}, {trimmedOwner}, {keyReg}, {run.CreatedAt}, {run.CreatedAt})
            ON CONFLICT (owner_id, registration_number) DO UPDATE SET
                updated_at = EXCLUDED.updated_at;
            """,
            cancellationToken);

        // Saving a run twice keeps the first one, which "Add" with SaveChanges cannot say.
        await db.Database.ExecuteSqlAsync(
            $"""
            INSERT INTO vehicle_case_runs (
                run_id, owner_id, registration_number, agent_id, agent_name, intent, reason_code,
                status, user_message, summary, requires_human_approval, draft_letter, created_at
            )
            VALUES ({run.RunId}, {trimmedOwner}, {keyReg}, {run.AgentId}, {run.AgentName}, {run.Intent}, {run.ReasonCode},
                {run.Status}, {run.UserMessage}, {run.Summary}, {run.RequiresHumanApproval}, {run.DraftLetter}, {run.CreatedAt})
            ON CONFLICT (run_id) DO NOTHING;
            """,
            cancellationToken);

        await tx.CommitAsync(cancellationToken);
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
            file.LatestVehicleJson,
            file.LatestVerificationJson,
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
                file.UpdatedAt))
            .ToListAsync(cancellationToken);
    }

    public ValueTask DisposeAsync()
    {
        Dispose();
        return ValueTask.CompletedTask;
    }

    public void Dispose() => KerbscopeDb.Close(_connectionString);
}
