using Kerbscope.Core.Interfaces;
using Kerbscope.Core.Verifiers;
using Npgsql;

namespace Kerbscope.Infrastructure.Persistence;

/// <summary>
/// Durable owner-scoped PostgreSQL implementation of <see cref="IVehicleCaseMemoryStore"/> using Npgsql 11.
/// Persists Vehicle Case File snapshots and specialist agent runs across sessions and restarts.
/// </summary>
public sealed class PostgresVehicleCaseMemoryStore : IVehicleCaseMemoryStore, IAsyncDisposable, IDisposable
{
    private readonly NpgsqlDataSource _dataSource;

    public PostgresVehicleCaseMemoryStore(string connectionString)
    {
        if (string.IsNullOrWhiteSpace(connectionString))
        {
            throw new ArgumentException("A PostgreSQL connection string is required.", nameof(connectionString));
        }

        _dataSource = NpgsqlDataSource.Create(connectionString);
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

        const string sql = """
            INSERT INTO vehicle_case_files (
                case_id, owner_id, registration_number, vehicle_source, mot_source,
                latest_vehicle_json, latest_verification_json, created_at, updated_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            ON CONFLICT (owner_id, registration_number) DO UPDATE SET
                vehicle_source = EXCLUDED.vehicle_source,
                mot_source = EXCLUDED.mot_source,
                latest_vehicle_json = EXCLUDED.latest_vehicle_json,
                latest_verification_json = EXCLUDED.latest_verification_json,
                updated_at = EXCLUDED.updated_at
            WHERE NOT $10 OR vehicle_case_files.latest_verification_json IS NULL;
            """;

        await using var conn = await _dataSource.OpenConnectionAsync(cancellationToken);
        await using (var cmd = new NpgsqlCommand(sql, conn)
        {
            Parameters =
            {
                new NpgsqlParameter { Value = Guid.NewGuid() },
                new NpgsqlParameter { Value = trimmedOwner },
                new NpgsqlParameter { Value = reg },
                new NpgsqlParameter { Value = vehicleSource },
                new NpgsqlParameter { Value = motSource },
                new NpgsqlParameter { Value = vehicleJson },
                new NpgsqlParameter { Value = verificationJson },
                new NpgsqlParameter { Value = now },
                new NpgsqlParameter { Value = now },
                new NpgsqlParameter { Value = keepSavedCheck }
            }
        })
        {
            await cmd.ExecuteNonQueryAsync(cancellationToken);
        }

        // Reuse the open connection so Maximum Pool Size=1 never deadlocks waiting for a second slot.
        return (await ReadCaseOnConnectionAsync(conn, trimmedOwner, reg, cancellationToken))!;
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

        await using var conn = await _dataSource.OpenConnectionAsync(cancellationToken);
        await using var tx = await conn.BeginTransactionAsync(cancellationToken);

        const string ensureCaseSql = """
            INSERT INTO vehicle_case_files (
                case_id, owner_id, registration_number, created_at, updated_at
            )
            VALUES ($1, $2, $3, $4, $5)
            ON CONFLICT (owner_id, registration_number) DO UPDATE SET
                updated_at = EXCLUDED.updated_at;
            """;

        await using (var ensureCmd = new NpgsqlCommand(ensureCaseSql, conn, tx)
        {
            Parameters =
            {
                new NpgsqlParameter { Value = Guid.NewGuid() },
                new NpgsqlParameter { Value = trimmedOwner },
                new NpgsqlParameter { Value = keyReg },
                new NpgsqlParameter { Value = run.CreatedAt },
                new NpgsqlParameter { Value = run.CreatedAt }
            }
        })
        {
            await ensureCmd.ExecuteNonQueryAsync(cancellationToken);
        }

        const string insertRunSql = """
            INSERT INTO vehicle_case_runs (
                run_id, owner_id, registration_number, agent_id, agent_name, intent, reason_code,
                status, user_message, summary, requires_human_approval, draft_letter, created_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
            ON CONFLICT (run_id) DO NOTHING;
            """;

        await using (var insertCmd = new NpgsqlCommand(insertRunSql, conn, tx)
        {
            Parameters =
            {
                new NpgsqlParameter { Value = run.RunId },
                new NpgsqlParameter { Value = trimmedOwner },
                new NpgsqlParameter { Value = keyReg },
                new NpgsqlParameter { Value = run.AgentId },
                new NpgsqlParameter { Value = run.AgentName },
                new NpgsqlParameter { Value = run.Intent },
                new NpgsqlParameter { Value = run.ReasonCode },
                new NpgsqlParameter { Value = run.Status },
                new NpgsqlParameter { Value = run.UserMessage },
                new NpgsqlParameter { Value = run.Summary },
                new NpgsqlParameter { Value = run.RequiresHumanApproval },
                new NpgsqlParameter { Value = (object?)run.DraftLetter ?? DBNull.Value },
                new NpgsqlParameter { Value = run.CreatedAt }
            }
        })
        {
            await insertCmd.ExecuteNonQueryAsync(cancellationToken);
        }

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

        await using var conn = await _dataSource.OpenConnectionAsync(cancellationToken);
        return await ReadCaseOnConnectionAsync(conn, ownerId.Trim(), reg, cancellationToken);
    }

    private static async Task<VehicleCaseFileRecord?> ReadCaseOnConnectionAsync(
        NpgsqlConnection conn,
        string ownerId,
        string reg,
        CancellationToken cancellationToken)
    {
        const string caseSql = """
            SELECT case_id, owner_id, registration_number, vehicle_source, mot_source,
                   latest_vehicle_json, latest_verification_json, created_at, updated_at
            FROM vehicle_case_files
            WHERE owner_id = $1 AND registration_number = $2;
            """;

        Guid caseId;
        string foundOwner;
        string foundReg;
        string? vehicleSource;
        string? motSource;
        string? latestVehicleJson;
        string? latestVerificationJson;
        DateTimeOffset createdAt;
        DateTimeOffset updatedAt;

        await using (var cmd = new NpgsqlCommand(caseSql, conn)
        {
            Parameters =
            {
                new NpgsqlParameter { Value = ownerId },
                new NpgsqlParameter { Value = reg }
            }
        })
        await using (var reader = await cmd.ExecuteReaderAsync(cancellationToken))
        {
            if (!await reader.ReadAsync(cancellationToken))
            {
                return null;
            }

            caseId = reader.GetGuid(0);
            foundOwner = reader.GetString(1);
            foundReg = reader.GetString(2);
            vehicleSource = reader.IsDBNull(3) ? null : reader.GetString(3);
            motSource = reader.IsDBNull(4) ? null : reader.GetString(4);
            latestVehicleJson = reader.IsDBNull(5) ? null : reader.GetString(5);
            latestVerificationJson = reader.IsDBNull(6) ? null : reader.GetString(6);
            createdAt = reader.GetFieldValue<DateTimeOffset>(7);
            updatedAt = reader.GetFieldValue<DateTimeOffset>(8);
        }

        const string runsSql = """
            SELECT run_id, owner_id, registration_number, agent_id, agent_name, intent, reason_code,
                   status, user_message, summary, requires_human_approval, draft_letter, created_at
            FROM vehicle_case_runs
            WHERE owner_id = $1 AND registration_number = $2
            ORDER BY created_at ASC;
            """;

        var runs = new List<VehicleCaseRunRecord>();
        await using (var runsCmd = new NpgsqlCommand(runsSql, conn)
        {
            Parameters =
            {
                new NpgsqlParameter { Value = foundOwner },
                new NpgsqlParameter { Value = foundReg }
            }
        })
        await using (var reader = await runsCmd.ExecuteReaderAsync(cancellationToken))
        {
            while (await reader.ReadAsync(cancellationToken))
            {
                runs.Add(new VehicleCaseRunRecord(
                    reader.GetGuid(0),
                    reader.GetString(1),
                    reader.GetString(2),
                    reader.GetString(3),
                    reader.GetString(4),
                    reader.GetString(5),
                    reader.GetString(6),
                    reader.GetString(7),
                    reader.GetString(8),
                    reader.GetString(9),
                    reader.GetBoolean(10),
                    reader.IsDBNull(11) ? null : reader.GetString(11),
                    reader.GetFieldValue<DateTimeOffset>(12)));
            }
        }

        return new VehicleCaseFileRecord(
            caseId,
            foundOwner,
            foundReg,
            vehicleSource,
            motSource,
            latestVehicleJson,
            latestVerificationJson,
            createdAt,
            updatedAt,
            runs);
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

        const string sql = """
            SELECT f.case_id, f.owner_id, f.registration_number, f.vehicle_source, f.mot_source,
                   COUNT(r.run_id)::int AS run_count, f.updated_at
            FROM vehicle_case_files f
            LEFT JOIN vehicle_case_runs r
                ON r.owner_id = f.owner_id AND r.registration_number = f.registration_number
            WHERE f.owner_id = $1
            GROUP BY f.case_id, f.owner_id, f.registration_number, f.vehicle_source, f.mot_source, f.updated_at
            ORDER BY f.updated_at DESC
            LIMIT $2;
            """;

        var results = new List<VehicleCaseSummaryRecord>();
        await using var conn = await _dataSource.OpenConnectionAsync(cancellationToken);
        await using var cmd = new NpgsqlCommand(sql, conn)
        {
            Parameters =
            {
                new NpgsqlParameter { Value = ownerId.Trim() },
                new NpgsqlParameter { Value = bounded }
            }
        };
        await using var reader = await cmd.ExecuteReaderAsync(cancellationToken);
        while (await reader.ReadAsync(cancellationToken))
        {
            results.Add(new VehicleCaseSummaryRecord(
                reader.GetGuid(0),
                reader.GetString(1),
                reader.GetString(2),
                reader.IsDBNull(3) ? null : reader.GetString(3),
                reader.IsDBNull(4) ? null : reader.GetString(4),
                reader.GetInt32(5),
                reader.GetFieldValue<DateTimeOffset>(6)));
        }

        return results;
    }

    public ValueTask DisposeAsync() => _dataSource.DisposeAsync();

    public void Dispose() => _dataSource.Dispose();
}
