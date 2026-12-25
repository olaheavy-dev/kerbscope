using System.Net;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Kerbscope.AcceptanceTests;

/// <summary>The garage quote page's API route (#142).</summary>
public sealed class QuoteCheckApiTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly HttpClient _client;

    public QuoteCheckApiTests(WebApplicationFactory<Program> factory) => _client = factory.CreateClient();

    private Task<HttpResponseMessage> PostAsync(object quote) =>
        _client.PostAsJsonAsync("/v1/verifiers/quote-check", quote);

    [Fact]
    public async Task AWrongTotal_ComesBackWithTheDifference()
    {
        var response = await PostAsync(new
        {
            lines = new[]
            {
                new { description = "Front brake pads", amountGbp = 180m, noVat = false },
                new { description = "Fitting", amountGbp = 141m, noVat = false },
            },
            vatMode = "Added",
            statedTotalGbp = 480m,
        });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(385.20m, body.GetProperty("totalGbp").GetDecimal());
        Assert.Equal(94.80m, body.GetProperty("totalDifferenceGbp").GetDecimal());
        Assert.Equal("WrongTotal", body.GetProperty("result").GetString());
    }

    [Fact]
    public async Task ALineWithNoPrice_IsRefused()
    {
        var response = await PostAsync(new { lines = new[] { new { description = "Pads" } }, vatMode = "Added" });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Contains("Each line needs a price.", await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task AQuoteWithNoLines_IsRefusedInPlainWords()
    {
        var response = await PostAsync(new { vatMode = "None" });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("Add at least one line.", body.GetProperty("error").GetString());
    }
}
