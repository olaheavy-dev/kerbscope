using Kerbscope.Core.Models;
using Kerbscope.Core.Recalls;
using Kerbscope.Infrastructure.Persistence;
using Kerbscope.Infrastructure.Rag;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.Extensions.Logging;
using Npgsql;

namespace Kerbscope.Infrastructure.GovUk;

/// <summary>
/// DVSA's whole recall file, as the ingestion job stored it, kept in memory (#698). When the database stops, the last copy
/// stays, with its own day.
/// </summary>
/// <param name="connectionString">Null or empty when the site has no database. The card then cannot check.</param>
public sealed partial class LoadedRecallFile(
    string? connectionString, ILogger<LoadedRecallFile> logger, params IInterceptor[] interceptors) : IModelRecalls, IDisposable
{
    // The same text as LivePassages and the store that counts the AI's money have, so that all use one pool.
    private readonly string? _connectionString = string.IsNullOrWhiteSpace(connectionString)
        ? null
        : new NpgsqlConnectionStringBuilder(connectionString) { MaxPoolSize = 10 }.ConnectionString;

    private PooledDbContextFactory<KerbscopeDbContext>? _factory;
    private volatile Copy? _latest;
    private string? _lastHash;

    /// <summary>The day is beside the file, because the job can find the same file on a later day.</summary>
    private sealed record Copy(RecallCatalogue Catalogue, string Hash, DateOnly DownloadedOn);

    public ModelRecalls Find(DvlaVehicleRecord vehicle) => _latest is { } copy
        ? copy.Catalogue.Find(vehicle) with { ReadOn = copy.DownloadedOn }
        : new ModelRecalls(ModelRecallsStatus.Unavailable);

    /// <summary>Only one call at a time.</summary>
    /// <returns>
    /// False when the database gave no answer, so that it is soon asked again. No file, or one that we cannot read, is an
    /// answer: asking often would keep a hosted database awake, and read the same 8 MB each time.
    /// </returns>
    public async Task<bool> RefreshAsync(CancellationToken ct)
    {
        if (_connectionString is null)
        {
            LogNoDatabase(logger);
            return true;
        }

        try
        {
            var factory = LazyInitializer.EnsureInitialized(ref _factory, () => KerbscopeDb.Factory(_connectionString, interceptors));
            await using var db = await factory.CreateDbContextAsync(ct);
            var file = db.RecallFiles.AsNoTracking().Where(row => row.SourceId == RagIngestion.RecallCardSource);
            if (await file.Select(row => new { row.ContentHash, row.DownloadedOn }).SingleOrDefaultAsync(ct) is not { } stored)
            {
                if (_latest is { } kept) LogFileGone(logger, kept.DownloadedOn);
                else LogNoFile(logger);
                return true;
            }

            if (stored.ContentHash == _lastHash)
            {
                if (_latest is { } same && same.Hash == stored.ContentHash) _latest = same with { DownloadedOn = stored.DownloadedOn };
                return true;
            }

            // Null when the job stored another file since the first question.
            if (await file.Where(row => row.ContentHash == stored.ContentHash).Select(row => row.Content).SingleOrDefaultAsync(ct) is not { } content)
            {
                return false;
            }

            RecallCatalogue fresh;
            try
            {
                using var text = new StreamReader(new MemoryStream(content));
                fresh = RecallCatalogue.Read(text, stored.DownloadedOn);
            }
            // The same bytes give the same fault, so they are not read again. After any other fault they are.
            catch (InvalidDataException error)
            {
                _lastHash = stored.ContentHash;
                LogNotRead(logger, error, _latest?.DownloadedOn);
                return true;
            }

            _lastHash = stored.ContentHash;
            _latest = new Copy(fresh, stored.ContentHash, stored.DownloadedOn);
            LogRead(logger, fresh.Count, stored.DownloadedOn);
            return true;
        }
        // Any fault: this runs in a hosted service, where one that gets out stops the whole server.
        catch (Exception error) when (!ct.IsCancellationRequested)
        {
            LogNotRead(logger, error, _latest?.DownloadedOn);
            return false;
        }
    }

    public void Dispose()
    {
        if (_connectionString is not null) KerbscopeDb.Close(_connectionString);
    }

    [LoggerMessage(Level = LogLevel.Information, Message = "Read the recall file: {Count} lines, downloaded on {DownloadedOn:yyyy-MM-dd}.")]
    private static partial void LogRead(ILogger logger, int count, DateOnly downloadedOn);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Could not read the recall file from the database. We keep the copy of {DownloadedOn:yyyy-MM-dd}.")]
    private static partial void LogNotRead(ILogger logger, Exception error, DateOnly? downloadedOn);

    [LoggerMessage(Level = LogLevel.Warning, Message = "The database has no recall file yet, so cars get no recalls. Run \"ingest --only recall-card\".")]
    private static partial void LogNoFile(ILogger logger);

    [LoggerMessage(Level = LogLevel.Warning, Message = "The database has no recall file any more. We keep the copy of {DownloadedOn:yyyy-MM-dd}.")]
    private static partial void LogFileGone(ILogger logger, DateOnly downloadedOn);

    [LoggerMessage(Level = LogLevel.Warning, Message = "There is no database, so cars get no recalls.")]
    private static partial void LogNoDatabase(ILogger logger);
}
