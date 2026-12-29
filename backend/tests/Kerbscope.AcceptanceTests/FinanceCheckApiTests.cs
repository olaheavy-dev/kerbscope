using System.Collections.Concurrent;
using System.Net;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace Kerbscope.AcceptanceTests;

/// <summary>The finance check's API route (#156, #157). Every figure is made up.</summary>
public sealed class FinanceCheckApiTests : IClassFixture<WebApplicationFactory<Program>>
{
    private const string Path = "/v1/finance/check";

    private readonly WebApplicationFactory<Program> _factory;
    private readonly HttpClient _client;

    public FinanceCheckApiTests(WebApplicationFactory<Program> factory) =>
        (_factory, _client) = (factory, factory.CreateClient());

    private Task<HttpResponseMessage> PostAsync(object figures) => _client.PostAsJsonAsync(Path, figures);

    [Fact]
    public async Task TheFirstWorkedExample_ComesBackInParts()
    {
        var response = await PostAsync(new
        {
            kind = "Pcp",
            depositGbp = 2000,
            dealerContributionGbp = 500,
            monthlyPaymentGbp = 295,
            numberOfPayments = 48,
            balloonPaymentGbp = 6500,
            feeAtEndGbp = 10,
            cashPriceGbp = 18000,
            printedTotalGbp = 23170
        });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(23170m, body.GetProperty("totalPayableGbp").GetDecimal());
        Assert.Equal(14160m, body.GetProperty("totalMonthlyPaymentsGbp").GetDecimal());
        Assert.Equal(5170m, body.GetProperty("aboveCashPriceGbp").GetDecimal());
        Assert.Equal(11585m, body.GetProperty("halfway").GetProperty("amountGbp").GetDecimal());
        Assert.Equal(31, body.GetProperty("halfway").GetProperty("reachedWithPayment").GetInt32());
        Assert.Equal(16660m, body.GetProperty("totalIfHandedBackGbp").GetDecimal());
        Assert.Equal(0m, body.GetProperty("printedTotal").GetProperty("differenceGbp").GetDecimal());
    }

    [Theory]
    [InlineData("""{"depositGbp":2000,"monthlyPaymentGbp":-295,"numberOfPayments":48,"balloonPaymentGbp":0}""", "MonthlyPaymentGbp")]
    [InlineData("""{"depositGbp":2000,"monthlyPaymentGbp":295,"numberOfPayments":48.5,"balloonPaymentGbp":0}""", "NumberOfPayments")]
    [InlineData("""{"depositGbp":2000,"monthlyPaymentGbp":295,"numberOfPayments":48,"balloonPaymentGbp":0,"paymentsMade":58,"paymentsMissed":2}""", "PaymentsMissed")]
    [InlineData("""{"monthlyPaymentGbp":295,"numberOfPayments":48,"balloonPaymentGbp":0}""", "DepositGbp")]
    public async Task AWrongFigure_IsA400ThatNamesTheField(string json, string field)
    {
        using var content = new StringContent(json, System.Text.Encoding.UTF8, "application/json");

        var response = await _client.PostAsync(Path, content);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(field, Assert.Single(body.GetProperty("errors").EnumerateObject()).Name);
    }

    private sealed class Lines : ILoggerProvider, ILogger
    {
        public ConcurrentQueue<string> Written { get; } = new();
        public ILogger CreateLogger(string categoryName) => this;
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(LogLevel logLevel) => true;
        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter) =>
            Written.Enqueue(formatter(state, exception) + exception);
        public void Dispose() { }
    }

    [Fact]
    public async Task TheTypedFigures_AreNotLogged()
    {
        var lines = new Lines();
        using var client = _factory.WithWebHostBuilder(builder => builder.ConfigureLogging(logging =>
            logging.SetMinimumLevel(LogLevel.Trace).AddFilter((_, _) => true).Services.AddSingleton<ILoggerProvider>(lines)))
            .CreateClient();

        foreach (var term in (object[])[48, 48.5, "a lot"])
        {
            using var response = await client.PostAsJsonAsync(Path, new
            {
                depositGbp = 7391.17,
                monthlyPaymentGbp = 613.29,
                numberOfPayments = term,
                balloonPaymentGbp = 8123.43
            });
        }

        Assert.NotEmpty(lines.Written);
        Assert.DoesNotContain(
            lines.Written,
            line => line.Contains("7391", StringComparison.Ordinal) || line.Contains("613.29", StringComparison.Ordinal) ||
                    line.Contains("8123", StringComparison.Ordinal));
    }
}
