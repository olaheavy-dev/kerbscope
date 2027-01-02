namespace Kerbscope.Infrastructure.Rag;

/// <summary>DVSA's recall file, for the recall card (#698).</summary>
/// <param name="DownloadedOn">The day on which a person downloaded it. Null when the job downloads it now.</param>
public sealed record RecallCardFile(
    Func<CancellationToken, Task<byte[]>> ReadAsync, DateOnly? DownloadedOn = null, int LeastLines = RecallCardFile.Least)
{
    /// <summary>The card used 14,962 lines of the file of 1 January 2027, and it grows.</summary>
    public const int Least = 10_000;
}
