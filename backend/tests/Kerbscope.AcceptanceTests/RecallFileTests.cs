using System.Collections.Concurrent;
using System.Net;
using Kerbscope.Core.Models;
using Kerbscope.Infrastructure.GovUk;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;

namespace Kerbscope.AcceptanceTests;

/// <summary>DVSA's recall file helps the server, and must never stop it (#131). Only the ingestion job downloads it (#698).</summary>
public sealed class RecallFileTests
{
    /// <summary>A look every 5 minutes would keep a hosted database awake, so only one that gives no answer is asked so soon.</summary>
    [Theory]
    [InlineData("", 360)]
    [InlineData("Host=127.0.0.1;Port=1;Timeout=2", 5)]
    public async Task ALiveServer_NeverAsksDvsaForTheFile_AndLooksAgainInTime(string database, int minutes)
    {
        var internet = new Internet();
        var clock = new Timers();
        await using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder => builder
            // Only DVLA has a key here. Real cars then need the real file, never the sample.
            .UseSetting("DvlaVes:ApiKey", "test-value")
            .UseSetting("DvlaVes:BaseUrl", "http://localhost:1")
            .UseSetting("ConnectionStrings:kerbscope", database)
            .ConfigureServices(services => services
                .AddSingleton<TimeProvider>(clock)
                .ConfigureHttpClientDefaults(http => http.ConfigurePrimaryHttpMessageHandler(() => internet))));
        using var client = factory.CreateClient();

        for (var i = 0; i < 100 && !clock.Waits.Contains(TimeSpan.FromMinutes(minutes)); i++) await Task.Delay(100);

        Assert.Contains(TimeSpan.FromMinutes(minutes), clock.Waits);
        Assert.Empty(internet.Asked);
        var recalls = Assert.IsType<LoadedRecallFile>(factory.Services.GetRequiredService<IModelRecalls>());
        Assert.Equal(ModelRecallsStatus.Unavailable, recalls.Find(new("YP17 KRI", "FORD", "FIESTA", 2017, "", "", null, null, "", "", "", "")).Status);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/health")).StatusCode);
    }

    [Fact]
    public async Task The_made_up_cars_use_the_sample_file()
    {
        await using var factory = new WebApplicationFactory<Program>();

        Assert.IsType<SampleModelRecalls>(factory.Services.GetRequiredService<IModelRecalls>());
    }

    private sealed class Timers : TimeProvider
    {
        public ConcurrentQueue<TimeSpan> Waits { get; } = new();

        public override ITimer CreateTimer(TimerCallback callback, object? state, TimeSpan dueTime, TimeSpan period)
        {
            Waits.Enqueue(dueTime);
            return base.CreateTimer(callback, state, dueTime, period);
        }
    }

    private sealed class Internet : HttpMessageHandler
    {
        public ConcurrentQueue<Uri?> Asked { get; } = new();

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Asked.Enqueue(request.RequestUri);
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.NotFound));
        }
    }
}
