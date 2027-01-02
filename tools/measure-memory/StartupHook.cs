using System.Diagnostics;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using Kerbscope.Agents.Llm;
using Kerbscope.Api;
using Kerbscope.Infrastructure.GovUk;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

/// <summary>
/// Runs inside the API while tools/measure-memory.sh measures it, and never on a live server. .NET loads it
/// because of DOTNET_STARTUP_HOOKS (https://github.com/dotnet/runtime/blob/main/docs/design/features/host-startup-hook.md),
/// so the image itself is not changed. It does four things:
/// it lets more than 2 requests a second go to the stand-in for DVLA, or filling the memory with cars would take
/// over 30 minutes; it writes made-up records of AI calls without end, so that the sender to Langfuse is as busy as it
/// can be; on the signal USR1 it writes how much is kept; and on USR2 it looks for a new recall file in the database, which
/// the API does 4 times a day.
/// </summary>
internal static class StartupHook
{
    private const int AskedForCounts = 10;
    private const int AskedForRecallFile = 12;

    // Kept here, because a registration that is thrown away stops listening.
    private static readonly List<PosixSignalRegistration> Signals = [];

    public static void Initialize() => DiagnosticListener.AllListeners.Subscribe(new Watcher<DiagnosticListener>(source =>
    {
        if (source.Name == "Microsoft.Extensions.Hosting")
        {
            source.Subscribe(new Watcher<KeyValuePair<string, object?>>(step =>
            {
                if (step is { Key: "HostBuilt", Value: IHost host })
                {
                    Start(host.Services);
                }
            }));
        }
    }));

    private static void Start(IServiceProvider services)
    {
        foreach (var provider in (string[])["DVLA", "DVSA"])
        {
            TurnsOf(services.GetRequiredKeyedService<ProviderTurns>(provider)) = new SemaphoreSlim(10_000, 10_000);
        }

        _ = WriteRecordsAsync(services.GetRequiredService<AiCallRecords>());

        Signals.Add(PosixSignalRegistration.Create((PosixSignal)AskedForCounts, signal =>
        {
            signal.Cancel = true;
            var cars = (InMemoryVehicleResponseCache)services.GetRequiredService<IVehicleResponseCache>();
            Console.WriteLine($"MEASURE cars={cars.DvlaEntryCount} histories={cars.MotEntryCount} visitors={services.GetRequiredService<VisitorDays>().Counted}");
        }));
        Signals.Add(PosixSignalRegistration.Create((PosixSignal)AskedForRecallFile, signal =>
        {
            signal.Cancel = true;
            _ = ReadRecallFileAsync(services);
        }));
    }

    /// <summary>1,000 a second, far more than a live server makes, so the queue that waits to be sent fills.</summary>
    private static async Task WriteRecordsAsync(AiCallRecords records)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromMilliseconds(100));
        while (await timer.WaitForNextTickAsync())
        {
            for (var i = 0; i < 100; i++)
            {
                records.Record(new AiCall(
                    AiStep.ChooseFacts, "claude-haiku-5-5", 900, 20, 0.000076m, 0.0001m, DateTimeOffset.UtcNow,
                    TimeSpan.FromSeconds(1), AiResult.Answered));
            }
        }
    }

    private static async Task ReadRecallFileAsync(IServiceProvider services)
    {
        try
        {
            var isAnswered = await services.GetRequiredService<LoadedRecallFile>().RefreshAsync(CancellationToken.None);
            Console.WriteLine($"MEASURE recall file {(isAnswered ? "looked for" : "NOT looked for")}");
        }
        catch (Exception error)
        {
            Console.WriteLine($"MEASURE recall file NOT looked for: {error}");
        }
    }

    [UnsafeAccessor(UnsafeAccessorKind.Field, Name = "_turns")]
    private static extern ref SemaphoreSlim TurnsOf(ProviderTurns turns);

    private sealed class Watcher<T>(Action<T> next) : IObserver<T>
    {
        public void OnNext(T value) => next(value);

        public void OnCompleted()
        {
        }

        public void OnError(Exception error)
        {
        }
    }
}
