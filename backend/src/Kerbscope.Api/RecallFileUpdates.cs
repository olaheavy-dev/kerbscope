using Kerbscope.Infrastructure.GovUk;

namespace Kerbscope.Api;

/// <summary>Reads the recall file from the database when the server starts, and then looks for a new one 4 times a day (#698).</summary>
internal sealed class RecallFileUpdates(LoadedRecallFile file, TimeProvider clock) : BackgroundService
{
    private static readonly TimeSpan Usual = TimeSpan.FromHours(6);
    private static readonly TimeSpan WithoutAnswer = TimeSpan.FromMinutes(5);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            var isAnswered = await file.RefreshAsync(stoppingToken);
            await Task.Delay(isAnswered ? Usual : WithoutAnswer, clock, stoppingToken);
        }
    }
}
