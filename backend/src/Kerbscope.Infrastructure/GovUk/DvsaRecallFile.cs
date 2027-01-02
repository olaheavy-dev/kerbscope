using Kerbscope.Core.Models;
using Kerbscope.Core.Recalls;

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
/// Where DVSA's whole recall file is (about 8 MB). Only the ingestion job downloads it (#698). The file is public, under the
/// Open Government Licence v3.0. No number plate is sent.
/// </summary>
public static class DvsaRecallFile
{
    public static readonly Uri Address = new("https://www.check-vehicle-recalls.service.gov.uk/documents/RecallsFile.csv");

    /// <summary>About four times today's size, so a wrong answer cannot fill the memory.</summary>
    public const int MostBytes = 32 * 1024 * 1024;
}
