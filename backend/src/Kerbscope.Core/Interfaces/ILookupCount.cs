namespace Kerbscope.Core.Interfaces;

/// <summary>Counts the cars that DVLA or DVSA are asked about for one visitor (#62).</summary>
public interface ILookupCount
{
    /// <returns>False when the visitor has no car check left for this car, so nobody may be asked.</returns>
    bool TryCount(string normalisedReg);

    /// <summary>True when this request was refused a car.</summary>
    bool IsRefused { get; }
}
