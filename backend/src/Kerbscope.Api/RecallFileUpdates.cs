using Kerbscope.Infrastructure.GovUk;

namespace Kerbscope.Api;

/// <summary>Fetches DVSA's recall file when the server starts, and then once a day.</summary>
internal sealed class RecallFileUpdates(DvsaRecallFile file, TimeProvider clock) : BackgroundService
{
    private static readonly TimeSpan Daily = TimeSpan.FromHours(24);
    private static readonly TimeSpan AfterFailure = TimeSpan.FromMinutes(30);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            var isRead = await file.RefreshAsync(stoppingToken);
            await Task.Delay(isRead ? Daily : AfterFailure, clock, stoppingToken);
        }
    }
}
