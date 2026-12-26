using Kerbscope.Core.Models;
using Kerbscope.Core.Recalls;
using Kerbscope.Core.Verifiers;
using Microsoft.Extensions.Logging;

namespace Kerbscope.Infrastructure.GovUk;

/// <summary>Which recalls may apply to a car of this model and age.</summary>
public interface IModelRecalls
{
    ModelRecalls Find(DvlaVehicleRecord vehicle);
}

/// <summary>A small part of DVSA's file, for the made-up sample cars. It needs no connection.</summary>
public sealed class SampleModelRecalls : IModelRecalls
{
    /// <summary>The day on which the lines were taken from DVSA's file.</summary>
    private static readonly DateOnly TakenOn = new(2026, 12, 26);

    private readonly RecallCatalogue _catalogue;

    public SampleModelRecalls(string path)
    {
        using var text = new StreamReader(path);
        _catalogue = RecallCatalogue.Read(text, TakenOn);
    }

    public ModelRecalls Find(DvlaVehicleRecord vehicle) => _catalogue.Find(vehicle);
}

/// <summary>
/// DVSA's whole recall file (about 8 MB), kept in memory. When a fetch fails, the last good copy stays, with its
/// own date.
/// The file is public, under the Open Government Licence v3.0. No number plate is sent.
/// </summary>
public sealed partial class DvsaRecallFile(
    Func<HttpClient> connect,
    TimeProvider clock,
    ILogger<DvsaRecallFile> logger,
    int leastLines = DvsaRecallFile.LeastLines) : IModelRecalls
{
    public static readonly Uri Address = new("https://www.check-vehicle-recalls.service.gov.uk/documents/RecallsFile.csv");

    /// <summary>About four times today's size, so a wrong answer cannot fill the memory.</summary>
    public const int MostBytes = 32 * 1024 * 1024;

    /// <summary>The file had more than 13,000 lines in December 2026, and it grows.</summary>
    public const int LeastLines = 10_000;

    private volatile RecallCatalogue? _latest;

    public ModelRecalls Find(DvlaVehicleRecord vehicle) =>
        _latest?.Find(vehicle) ?? new ModelRecalls(ModelRecallsStatus.Unavailable);

    /// <summary>False when the last copy, if there is one, stays.</summary>
    public async Task<bool> RefreshAsync(CancellationToken ct)
    {
        try
        {
            using var client = connect();
            var bytes = await client.GetByteArrayAsync(Address, ct);
            using var text = new StreamReader(new MemoryStream(bytes));
            var fresh = RecallCatalogue.Read(text, JevVerifiers.GetUkToday(clock));
            // After a restart there is no last copy to compare with.
            if (fresh.Count < leastLines) throw new InvalidDataException($"The recall file has only {fresh.Count} recalls.");
            // The file only grows, so a much shorter one was cut off on its way here.
            if (_latest is { } last && fresh.Count < last.Count * 0.9)
            {
                throw new InvalidDataException($"The recall file has {fresh.Count} recalls, and the last one had {last.Count}.");
            }

            _latest = fresh;
            LogRead(logger, fresh.Count);
            return true;
        }
        // Any fault: this runs in a hosted service, where one that gets out stops the whole server.
        catch (Exception error) when (!ct.IsCancellationRequested)
        {
            LogNotRead(logger, error, _latest?.ReadOn);
            return false;
        }
    }

    [LoggerMessage(Level = LogLevel.Information, Message = "Read DVSA's recall file: {Count} lines.")]
    private static partial void LogRead(ILogger logger, int count);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Could not read DVSA's recall file. We keep the copy of {ReadOn}.")]
    private static partial void LogNotRead(ILogger logger, Exception error, DateOnly? readOn);
}
