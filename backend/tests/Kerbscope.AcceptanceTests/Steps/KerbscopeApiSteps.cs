using Kerbscope.Api;
using System.Globalization;
using System.Net;
using System.Text.Json;
using System.Text.Json.Serialization;
using Kerbscope.Agents.Harness;
using Kerbscope.Core.Models;
using Kerbscope.Core.Rag;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Reqnroll;

namespace Kerbscope.AcceptanceTests.Steps;

[Binding]
public sealed class KerbscopeApiSteps : IDisposable
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() }
    };

    private sealed class FixedTimeProvider(DateTimeOffset utcNow) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => utcNow;
    }

    private readonly WebApplicationFactory<Program> _factory = new WebApplicationFactory<Program>()
        .WithWebHostBuilder(builder =>
        {
            builder.ConfigureServices(services =>
            {
                services.RemoveAll<TimeProvider>();
                services.AddSingleton<TimeProvider>(
                    new FixedTimeProvider(new DateTimeOffset(2026, 12, 20, 12, 0, 0, TimeSpan.Zero)));
            });
        });
    private readonly HttpClient _client;
    private HttpResponseMessage? _response;
    private JsonDocument? _body;

    public KerbscopeApiSteps()
    {
        _client = _factory.CreateClient();
    }

    [When("I audit vehicle registration {string}")]
    public async Task WhenIAuditVehicleRegistration(string registration)
    {
        _response = await _client.PostAsJsonAsync(
            "/v1/vehicles/audit",
            new VehicleAuditRequest(registration),
            JsonOptions);

        await ParseBodyAsync();
    }

    [When("I check CRA eligibility for a {string} sale paid via {string} purchased on {string} with a fault reported on {string}")]
    public async Task WhenICheckCraEligibility(
        string sellerType,
        string paymentMethod,
        string purchaseDate,
        string faultDate)
    {
        var req = new CraCheckRequest(
            DateOnly.Parse(purchaseDate, CultureInfo.InvariantCulture),
            DateOnly.Parse(faultDate, CultureInfo.InvariantCulture),
            Enum.Parse<SellerType>(sellerType),
            Enum.Parse<PaymentMethod>(paymentMethod));

        _response = await _client.PostAsJsonAsync("/v1/verifiers/cra-window", req, JsonOptions);
        await ParseBodyAsync();
    }

    [Then("the API responds with HTTP {int}")]
    public void ThenTheApiRespondsWithHttp(int expectedStatusCode)
    {
        Assert.NotNull(_response);
        Assert.Equal((HttpStatusCode)expectedStatusCode, _response.StatusCode);
    }

    [Then("the vehicle is marked ULEZ compliant")]
    public void ThenTheVehicleIsMarkedUlezCompliant()
    {
        Assert.NotNull(_body);
        Assert.True(_body.RootElement.GetProperty("verification").GetProperty("ulezCompliant").GetBoolean());
    }

    [Then("the vehicle is marked not ULEZ compliant")]
    public void ThenTheVehicleIsMarkedNotUlezCompliant()
    {
        Assert.NotNull(_body);
        Assert.False(_body.RootElement.GetProperty("verification").GetProperty("ulezCompliant").GetBoolean());
    }

    [Then("mileage clocking is not detected")]
    public void ThenMileageClockingIsNotDetected()
    {
        Assert.NotNull(_body);
        Assert.False(_body.RootElement.GetProperty("verification").GetProperty("clockingDetected").GetBoolean());
    }

    [Then("mileage clocking is detected")]
    public void ThenMileageClockingIsDetected()
    {
        Assert.NotNull(_body);
        Assert.True(_body.RootElement.GetProperty("verification").GetProperty("clockingDetected").GetBoolean());
    }

    [Then("the CRA tier is {string}")]
    public void ThenTheCraTierIs(string expectedTier)
    {
        Assert.NotNull(_body);
        var tierProp = _body.RootElement.GetProperty("tier");
        var actual = tierProp.ValueKind == JsonValueKind.Number
            ? ((CraTier)tierProp.GetInt32()).ToString()
            : tierProp.GetString();
        Assert.Equal(expectedTier, actual);
    }

    [Then("the CRA summary mentions {string}")]
    public void ThenTheCraSummaryMentions(string expectedSubstring)
    {
        Assert.NotNull(_body);
        var summary = _body.RootElement.GetProperty("summary").GetString() ?? string.Empty;
        Assert.Contains(expectedSubstring, summary, StringComparison.OrdinalIgnoreCase);
    }

    [When("I check CRA eligibility for a credit card purchase with a cash price of {string}")]
    public async Task WhenICheckCraEligibilityWithACashPrice(string cashPrice)
    {
        var req = new CraCheckRequest(
            new DateOnly(2026, 12, 1),
            new DateOnly(2026, 12, 10),
            SellerType.Dealer,
            PaymentMethod.CreditCard,
            decimal.Parse(cashPrice, CultureInfo.InvariantCulture));

        _response = await _client.PostAsJsonAsync("/v1/verifiers/cra-window", req, JsonOptions);
        await ParseBodyAsync();
    }

    [Then("credit card liability is {string}")]
    public void ThenCreditCardLiabilityIs(string expected)
    {
        Assert.NotNull(_body);
        Assert.Equal(expected, _body.RootElement.GetProperty("creditCardLiability").GetString());
    }

    [Then("no credit card liability is assessed")]
    public void ThenNoCreditCardLiabilityIsAssessed()
    {
        Assert.NotNull(_body);
        Assert.Equal(JsonValueKind.Null, _body.RootElement.GetProperty("creditCardLiability").ValueKind);
    }

    [Then("the ULEZ status is {string}")]
    public void ThenTheUlezStatusIs(string expected)
    {
        Assert.NotNull(_body);
        Assert.Equal(expected, _body.RootElement.GetProperty("verification").GetProperty("ulezStatus").GetString());
    }

    [Then("the MOT history was read")]
    public void ThenTheMotHistoryWasRead()
    {
        Assert.NotNull(_body);
        Assert.True(_body.RootElement.GetProperty("motHistoryRead").GetBoolean());
    }

    [When("I search the knowledge base for {string}")]
    public async Task WhenISearchTheKnowledgeBaseFor(string query)
    {
        _response = await _client.PostAsJsonAsync(
            "/v1/knowledge/search",
            new RagSearchRequest(query),
            JsonOptions);

        await ParseBodyAsync();
    }

    [When("I search the {string} collection for {string}")]
    public async Task WhenISearchTheCollectionFor(string collectionName, string query)
    {
        var collection = Enum.Parse<RagCollection>(collectionName);
        _response = await _client.PostAsJsonAsync(
            "/v1/knowledge/search",
            new RagSearchRequest(query, collection),
            JsonOptions);

        await ParseBodyAsync();
    }

    [When("I search the knowledge base for {string} with topK {int}")]
    public async Task WhenISearchTheKnowledgeBaseWithTopK(string query, int topK)
    {
        _response = await _client.PostAsJsonAsync(
            "/v1/knowledge/search",
            new RagSearchRequest(query, TopK: topK),
            JsonOptions);

        await ParseBodyAsync();
    }

    [Then("the search results include section {string} with licence {string}")]
    public void ThenTheSearchResultsIncludeSectionWithLicence(string expectedSection, string expectedLicence)
    {
        Assert.NotNull(_body);
        var hits = _body.RootElement.GetProperty("hits").EnumerateArray().ToList();
        Assert.NotEmpty(hits);
        Assert.Contains(hits, h =>
            h.GetProperty("sectionRef").GetString() == expectedSection &&
            h.GetProperty("citation").GetProperty("licence").GetString() == expectedLicence);
    }

    [Then("all search results belong to collection {string}")]
    public void ThenAllSearchResultsBelongToCollection(string expectedCollection)
    {
        Assert.NotNull(_body);
        var hits = _body.RootElement.GetProperty("hits").EnumerateArray().ToList();
        Assert.NotEmpty(hits);
        Assert.All(hits, h =>
            Assert.Equal(expectedCollection, h.GetProperty("collection").GetString()));
    }

    [When("I request the MCP server status")]
    public async Task WhenIRequestTheMcpServerStatus()
    {
        _response = await _client.GetAsync("/v1/mcp/status");
        await ParseBodyAsync();
    }

    [Then("the MCP server advertises transport {string} at {string} with {int} allowlisted tools")]
    public void ThenTheMcpServerAdvertisesTransportAtWithAllowlistedTools(
        string expectedTransport,
        string expectedEndpoint,
        int expectedToolCount)
    {
        Assert.NotNull(_body);
        Assert.True(_body.RootElement.GetProperty("enabled").GetBoolean());
        Assert.Equal(expectedTransport, _body.RootElement.GetProperty("transport").GetString());
        Assert.Equal(expectedEndpoint, _body.RootElement.GetProperty("endpoint").GetString());
        Assert.Equal(expectedToolCount, _body.RootElement.GetProperty("allowedTools").GetArrayLength());
    }

    [When("I request the assistant harness policy")]
    public async Task WhenIRequestTheAssistantHarnessPolicy()
    {
        _response = await _client.GetAsync("/v1/assistant/harness");
        await ParseBodyAsync();
    }

    [Then("the assistant harness reports enabled status with max handoffs via agents endpoint")]
    public async Task ThenTheAssistantHarnessReportsEnabledStatusWithMaxHandoffsViaAgentsEndpoint()
    {
        Assert.NotNull(_body);
        Assert.True(_body.RootElement.GetProperty("enabled").GetBoolean());
        Assert.True(_body.RootElement.GetProperty("maximumRunDurationSeconds").GetInt32() >= 5);

        var agentsResponse = await _client.GetAsync("/v1/assistant/agents");
        agentsResponse.EnsureSuccessStatusCode();
        using var agentsDoc = JsonDocument.Parse(await agentsResponse.Content.ReadAsStringAsync());
        Assert.Equal("Kerbscope Orchestrator", agentsDoc.RootElement.GetProperty("orchestratorName").GetString());
        Assert.Equal(1, agentsDoc.RootElement.GetProperty("maximumHandoffs").GetInt32());
        Assert.Equal(4, agentsDoc.RootElement.GetProperty("specialists").GetArrayLength());
    }

    [When("I ask the assistant about {string} with message {string} for registration {string}")]
    public async Task WhenIAskTheAssistantAboutATopic(string topic, string message, string registration)
    {
        _response = await _client.PostAsJsonAsync(
            "/v1/assistant/run",
            new AgentRunRequest(message, RegistrationNumber: registration, Topic: Enum.Parse<HelpTopic>(topic)),
            JsonOptions);
        await ParseBodyAsync();
    }

    [Then("the error says {string}")]
    public async Task ThenTheErrorSays(string text) =>
        Assert.Contains(text, await _response!.Content.ReadAsStringAsync(), StringComparison.Ordinal);

    [When("I send the assistant the unknown topic {string}")]
    public async Task WhenISendAnUnknownTopic(string topic) =>
        _response = await _client.PostAsJsonAsync("/v1/assistant/run", new { message = "Hello", topic });

    [When("I send the assistant topic number {int}")]
    public async Task WhenISendATopicNumber(int topic) =>
        _response = await _client.PostAsJsonAsync("/v1/assistant/run", new { message = "Hello", topic });

    [When("I ask an unclear question {string} for registration {string} at {string}")]
    public async Task WhenIAskAnUnclearQuestion(string message, string registration, string address)
    {
        _response = await _client.PostAsJsonAsync(
            address, new AgentRunRequest(message, RegistrationNumber: registration), JsonOptions);
        Assert.Contains("TopicNeeded", await _response.Content.ReadAsStringAsync(), StringComparison.Ordinal);
    }

    [When("I run the assistant with message {string}")]
    public async Task WhenIRunTheAssistantWithMessage(string message)
    {
        _response = await _client.PostAsJsonAsync(
            "/v1/assistant/run",
            new AgentRunRequest(message),
            JsonOptions);
        await ParseBodyAsync();
    }

    [When("I ask the assistant {string} about a {string} sale purchased on {string} with a fault reported on {string} through {string}")]
    public async Task WhenIAskTheAssistantAboutASale(
        string message, string seller, string purchaseDate, string faultDate, string path)
    {
        _response = await _client.PostAsJsonAsync(
            path,
            new AgentRunRequest(message, Topic: HelpTopic.Letter, CraInput: new CraCheckInput(
                DateOnly.Parse(purchaseDate, CultureInfo.InvariantCulture),
                DateOnly.Parse(faultDate, CultureInfo.InvariantCulture),
                Enum.Parse<SellerType>(seller),
                PaymentMethod.Cash)),
            JsonOptions);
        await ParseBodyAsync();
    }

    [When("I send rights dates without a seller type to {string}")]
    public Task WhenISendRightsDatesWithoutASellerType(string path) =>
        SendRightsDatesWithOnlyAsync(path, "\"paymentMethod\":\"Cash\"");

    [When("I send rights dates without a payment method to {string}")]
    public Task WhenISendRightsDatesWithoutAPaymentMethod(string path) =>
        SendRightsDatesWithOnlyAsync(path, "\"sellerType\":\"Dealer\"");

    private async Task SendRightsDatesWithOnlyAsync(string path, string field)
    {
        var dates = $"\"purchaseDate\":\"2026-12-01\",\"faultReportedDate\":\"2026-12-15\",{field}";
        var json = path.Contains("assistant", StringComparison.Ordinal)
            ? $"{{\"message\":\"Draft a letter\",\"craInput\":{{{dates}}}}}"
            : $"{{{dates}}}";
        using var content = new StringContent(json, System.Text.Encoding.UTF8, "application/json");
        _response = await _client.PostAsync(path, content);
    }

    [When("I check CRA eligibility with the seller type sent as the number {int}")]
    public async Task WhenICheckCraEligibilityWithANumericSellerType(int sellerType)
    {
        var json = $"{{\"purchaseDate\":\"2026-12-01\",\"faultReportedDate\":\"2026-12-15\",\"sellerType\":{sellerType},\"paymentMethod\":\"Cash\"}}";
        using var content = new StringContent(json, System.Text.Encoding.UTF8, "application/json");
        _response = await _client.PostAsync("/v1/verifiers/cra-window", content);
    }

    [Then("the assistant returns no draft letter")]
    public void ThenTheAssistantReturnsNoDraftLetter()
    {
        Assert.NotNull(_body);
        Assert.Equal(JsonValueKind.Null, _body.RootElement.GetProperty("draftLetter").ValueKind);
    }

    [Then("the assistant summary mentions {string}")]
    public void ThenTheAssistantSummaryMentions(string expected)
    {
        Assert.NotNull(_body);
        Assert.Contains(expected, _body.RootElement.GetProperty("summary").GetString());
    }

    [Then("the assistant summary does not mention {string}")]
    public void ThenTheAssistantSummaryDoesNotMention(string unexpected)
    {
        Assert.NotNull(_body);
        Assert.DoesNotContain(unexpected, _body.RootElement.GetProperty("summary").GetString());
    }

    [Then("the assistant hands off to {string} with status {string}")]
    public void ThenTheAssistantHandsOffToWithStatus(string expectedAgentId, string expectedStatus)
    {
        Assert.NotNull(_body);
        Assert.Equal(expectedAgentId, _body.RootElement.GetProperty("handoff").GetProperty("toAgentId").GetString());
        Assert.Equal(expectedStatus, _body.RootElement.GetProperty("status").GetString());
    }

    [Given("I am signed in as dev user {string}")]
    public void GivenIAmSignedInAsDevUser(string userId)
    {
        _client.DefaultRequestHeaders.Remove("X-Dev-User");
        _client.DefaultRequestHeaders.Add("X-Dev-User", userId);
    }

    [When("I save the car with registration {string}")]
    public async Task WhenISaveTheCarWithRegistration(string registration)
    {
        _response = await _client.PostAsJsonAsync(
            "/v1/cases/save-car",
            new VehicleAuditRequest(registration),
            JsonOptions);
        await ParseBodyAsync();
    }

    [When("I look up the persisted case file for registration {string}")]
    public async Task WhenILookUpThePersistedCaseFileForRegistration(string registration)
    {
        _response = await _client.PostAsJsonAsync(
            "/v1/cases/lookup",
            new VehicleAuditRequest(registration),
            JsonOptions);
        await ParseBodyAsync();
    }

    [Then("the persisted case file for {string} contains exactly {int} specialist run")]
    public void ThenThePersistedCaseFileForContainsExactlySpecialistRun(string expectedReg, int runs)
    {
        Assert.NotNull(_body);
        var caseFile = _body.RootElement.GetProperty("caseFile");
        Assert.Equal(expectedReg, caseFile.GetProperty("registrationNumber").GetString());
        Assert.Equal(runs, caseFile.GetProperty("runs").GetArrayLength());
    }

    private async Task ParseBodyAsync()
    {
        _body?.Dispose();
        _body = null;
        if (_response is null) return;
        var text = await _response.Content.ReadAsStringAsync();
        if (!string.IsNullOrWhiteSpace(text))
        {
            _body = JsonDocument.Parse(text);
        }
    }

    public void Dispose()
    {
        _body?.Dispose();
        _response?.Dispose();
        _client.Dispose();
        _factory.Dispose();
    }
}
