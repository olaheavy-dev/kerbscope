using System.Net;
using System.Net.Sockets;
using System.Text;
using Kerbscope.Agents.Harness;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http.Metadata;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.Routing;
using Microsoft.AspNetCore.Server.Kestrel.Core;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

namespace Kerbscope.AcceptanceTests;

/// <summary>
/// No call can fill the API's memory with a large body (#388). With the real web server, because the test server
/// has no limit on a body.
/// </summary>
public sealed class BodyLimitTests
{
    /// <summary>The largest body that any endpoint may take. Twenty at once are then 1.3 MB.</summary>
    private const long MostForAnyEndpoint = 65_536;

    private static WebApplicationFactory<Program> Server()
    {
        var server = new WebApplicationFactory<Program>().WithWebHostBuilder(builder => builder
            .UseEnvironment("Testing")
            .WithRoomForManyRequests());
        server.UseRealServer();
        return server;
    }

    /// <summary>Every address that can take a body, so a new one is tested with no change here.</summary>
    private static (string Method, string Path, long Limit)[] EndpointsWithABody(IServiceProvider services)
    {
        var usual = services.GetRequiredService<IOptions<KestrelServerOptions>>().Value.Limits.MaxRequestBodySize;
        return
        [
            .. from endpoint in services.GetRequiredService<EndpointDataSource>().Endpoints.OfType<RouteEndpoint>()
               let own = endpoint.Metadata.GetMetadata<IRequestSizeLimitMetadata>()
               let limit = (own is null ? usual : own.MaxRequestBodySize) ?? long.MaxValue
               from method in endpoint.Metadata.GetMetadata<IHttpMethodMetadata>()?.HttpMethods ?? ["POST"]
               where method is not ("GET" or "HEAD" or "OPTIONS")
               select (method, "/" + endpoint.RoutePattern.RawText!.TrimStart('/'), limit)
        ];
    }

    /// <summary>Sends the start of a call, never its end, and gives the status that comes back.</summary>
    private static async Task<string> StatusOfUnfinishedCallAsync(int port, string method, string path, string length, string body)
    {
        using var caller = new TcpClient();
        await caller.ConnectAsync(IPAddress.Loopback, port);
        var stream = caller.GetStream();
        await stream.WriteAsync(Encoding.ASCII.GetBytes(
            $"{method} {path} HTTP/1.1\r\nHost: localhost\r\nContent-Type: application/json\r\n" +
            $"Accept: application/json, text/event-stream\r\n{length}\r\n\r\n{body}"));
        using var reader = new StreamReader(stream, Encoding.ASCII);
        try
        {
            return await reader.ReadLineAsync().WaitAsync(TimeSpan.FromSeconds(3)) ?? "closed";
        }
        catch (TimeoutException)
        {
            return "still waiting for more";
        }
    }

    [Fact]
    public async Task EveryEndpointThatTakesABody_RefusesALargeOne_BeforeItHasAllOfIt()
    {
        await using var server = Server();
        using var client = server.CreateClient();
        var port = client.BaseAddress!.Port;
        var endpoints = EndpointsWithABody(server.Services);
        var wrong = new List<string>();

        foreach (var (method, path, limit) in endpoints)
        {
            if (limit > MostForAnyEndpoint)
            {
                wrong.Add($"{method} {path} takes {limit} bytes");
            }

            // A JSON text that has not ended, so nothing but the limit can refuse it.
            var tooMuch = "\"" + new string('x', (int)Math.Min(limit, MostForAnyEndpoint));
            var calls = new[]
            {
                (Name: "with a length", Length: "Content-Length: 25000000", Body: ""),
                (Name: "in pieces", Length: "Transfer-Encoding: chunked", Body: $"{tooMuch.Length:x}\r\n{tooMuch}\r\n")
            };
            foreach (var (name, length, body) in calls)
            {
                var status = await StatusOfUnfinishedCallAsync(port, method, path, length, body);
                if (!status.StartsWith("HTTP/1.1 413 ", StringComparison.Ordinal))
                {
                    wrong.Add($"{method} {path} {name}: {status}");
                }
            }
        }

        // One that the page uses, and the one that is not written with MapPost.
        Assert.Contains(endpoints, endpoint => endpoint.Path == "/v1/assistant/stream");
        Assert.Contains(endpoints, endpoint => endpoint.Path.TrimEnd('/') == "/mcp");
        Assert.True(wrong.Count == 0, string.Join('\n', wrong));
    }

    /// <summary>JsonContent writes this letter as six bytes, "\u00E9", and no letter takes more.</summary>
    private static string Longest(int characters) => new('é', characters);

    [Theory]
    [InlineData("/v1/assistant/run", false)]
    [InlineData("/v1/assistant/stream", false)]
    [InlineData("/v1/assistant/run", true)]
    public async Task TheLongestQuestion_AndTheLetter_StillWork(string path, bool dealerLetter)
    {
        await using var server = Server();
        using var client = server.CreateClient();

        using var response = await client.PostAsJsonAsync(path, new
        {
            message = Longest(1_000),
            registrationNumber = "YP17 KRI",
            topic = dealerLetter ? "Letter" : "Rights",
            dealerLetter,
            // As many earlier questions as the page sends, each as long as a question can be.
            history = Enumerable.Repeat(new
            {
                question = Longest(1_000),
                topic = "Rights",
                factIds = AnswerFacts.AllIds,
                registrationNumber = "YP17 KRI"
            }, 3),
            craInput = new
            {
                purchaseDate = "2026-01-10",
                faultReportedDate = "2026-01-20",
                sellerType = "Dealer",
                paymentMethod = "HpFinance",
                cashPriceGbp = 99_999.99m
            }
        });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Theory]
    [InlineData("/v1/verifiers/quote-check")]
    [InlineData("/v1/verifiers/quote-math")]
    public async Task TheLongestQuote_StillWorks(string path)
    {
        await using var server = Server();
        using var client = server.CreateClient();
        object quote = path.EndsWith("check", StringComparison.Ordinal)
            ? new
            {
                lines = Enumerable.Repeat(new { description = Longest(200), amountGbp = 99_999.99m, noVat = false }, 50),
                vatMode = "Included",
                statedVatGbp = 99_999.99m,
                statedTotalGbp = 99_999.99m
            }
            : Enumerable.Repeat(new { description = Longest(200), exVatAmountGbp = 99_999.99m, matchesMotDefect = false }, 50);

        using var response = await client.PostAsJsonAsync(path, quote);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }
}
