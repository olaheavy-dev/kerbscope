using System.Collections.Concurrent;
using System.Diagnostics;

namespace Kerbscope.AcceptanceTests;

/// <summary>
/// The traces of one test's own requests. The listener hears every test that runs at the same time, so it keeps only
/// one trace id: send <see cref="Header"/> as "traceparent".
/// </summary>
internal sealed class RequestTraces : IDisposable
{
    private readonly ActivityTraceId _mine = ActivityTraceId.CreateRandom();
    private readonly ConcurrentQueue<string> _lines = new();
    private readonly ActivityListener _listener;
    private int _requests;

    public RequestTraces()
    {
        _listener = new ActivityListener
        {
            ShouldListenTo = _ => true,
            Sample = (ref _) => ActivitySamplingResult.AllDataAndRecorded,
            ActivityStopped = activity =>
            {
                if (activity.TraceId != _mine)
                {
                    return;
                }

                _lines.Enqueue(string.Join(' ', activity.TagObjects.Select(tag => $"{tag.Key}={tag.Value}")
                    .Concat(activity.Baggage.Select(item => $"{item.Key}={item.Value}"))
                    .Prepend(activity.DisplayName)));
                if (activity.OperationName == "Microsoft.AspNetCore.Hosting.HttpRequestIn")
                {
                    Interlocked.Increment(ref _requests);
                }
            },
        };
        ActivitySource.AddActivityListener(_listener);
    }

    public string Header => $"00-{_mine}-{ActivitySpanId.CreateRandom()}-01";

    /// <summary>The server ends a trace just after it has answered, so this waits until each request has ended.</summary>
    public async Task<IReadOnlyCollection<string>> OfAsync(int requests)
    {
        var waited = Stopwatch.StartNew();
        while (Volatile.Read(ref _requests) < requests)
        {
            Assert.True(waited.Elapsed < TimeSpan.FromSeconds(20), $"{_requests} of {requests} requests have a trace.");
            await Task.Delay(10);
        }

        return _lines;
    }

    public void Dispose() => _listener.Dispose();
}
