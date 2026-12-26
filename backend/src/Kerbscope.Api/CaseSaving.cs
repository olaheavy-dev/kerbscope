namespace Kerbscope.Api;

/// <summary>Saves a result for a signed-in person, and never lets a failed save take the result away.</summary>
public static class CaseSaving
{
    /// <summary>The person waits for the save, so a database that does not answer gets only this long.</summary>
    private static readonly TimeSpan LongestWait = TimeSpan.FromSeconds(5);

    /// <summary>Only the error's type is logged, because its text can hold a number plate or a question.</summary>
    public static async Task TrySaveAsync(Func<CancellationToken, Task> save, ILogger logger, CancellationToken ct)
    {
        using var limit = CancellationTokenSource.CreateLinkedTokenSource(ct);
        limit.CancelAfter(LongestWait);
        try
        {
            await save(limit.Token);
        }
        catch (Exception error) when (!ct.IsCancellationRequested)
        {
            logger.LogError("A result could not be saved ({ExceptionType}).", error.GetType().Name);
        }
    }
}
