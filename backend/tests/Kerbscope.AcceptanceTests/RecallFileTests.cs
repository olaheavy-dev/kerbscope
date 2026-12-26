using System.Net;
using Kerbscope.Infrastructure.GovUk;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

namespace Kerbscope.AcceptanceTests;

/// <summary>DVSA's recall file helps the server, and must never stop it (#131).</summary>
public sealed class RecallFileTests
{
    [Fact]
    public async Task A_fault_that_nobody_expected_does_not_stop_the_server()
    {
        var site = new BrokenSite();
        await using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            // Only DVLA has a key here. Real cars then need the real file, never the sample.
            builder.UseSetting("DvlaVes:ApiKey", "test-value");
            builder.UseSetting("DvlaVes:BaseUrl", "http://localhost:1");
            builder.ConfigureServices(services => services
                .AddHttpClient(nameof(DvsaRecallFile))
                .ConfigurePrimaryHttpMessageHandler(() => site));
        });
        using var client = factory.CreateClient();

        await site.Asked.Task.WaitAsync(TimeSpan.FromSeconds(20));
        // The fault now goes up through the service that runs the fetch.
        await Task.Delay(TimeSpan.FromMilliseconds(500));

        Assert.IsType<DvsaRecallFile>(factory.Services.GetRequiredService<IModelRecalls>());
        Assert.False(factory.Services.GetRequiredService<IHostApplicationLifetime>().ApplicationStopping.IsCancellationRequested);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/health")).StatusCode);
    }

    [Fact]
    public async Task The_made_up_cars_use_the_sample_file()
    {
        await using var factory = new WebApplicationFactory<Program>();

        Assert.IsType<SampleModelRecalls>(factory.Services.GetRequiredService<IModelRecalls>());
    }

    private sealed class BrokenSite : HttpMessageHandler
    {
        public TaskCompletionSource Asked { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Asked.TrySetResult();
            throw new NotSupportedException("A kind of error that nobody expected");
        }
    }
}
