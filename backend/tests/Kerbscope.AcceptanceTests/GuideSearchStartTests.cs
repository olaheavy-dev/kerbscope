using System.Text.Json;
using Kerbscope.Agents.Llm;
using Kerbscope.Core.Rag;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;

namespace Kerbscope.AcceptanceTests;

/// <summary>The switch of the search by meaning (#671).</summary>
public sealed class GuideSearchStartTests
{
    private const string Nowhere = "Host=127.0.0.1;Port=1;Username=nobody;Password=made-up;Timeout=1";

    [Theory]
    [InlineData(null)]
    [InlineData("false")]
    public async Task Off_NothingOfItIsMade_AndNoKeyIsNeeded(string? isOn)
    {
        await using var server = Server(isOn, key: "", database: "");
        using var client = server.CreateClient();

        using var scope = server.Services.CreateScope();

        Assert.Null(scope.ServiceProvider.GetService<IGuideSearch>());
        Assert.Null(scope.ServiceProvider.GetService<AiDailyLimit>());
    }

    [Theory]
    [InlineData("", Nowhere, "Embeddings__ApiKey")]
    [InlineData("made-up", "", "ConnectionStrings__kerbscope")]
    public async Task On_WithoutTheKeyOrTheDatabase_TheServerDoesNotStart(string key, string database, string setting)
    {
        await using var server = Server("true", key, database);

        var error = Assert.Throws<InvalidOperationException>(() => server.CreateClient());

        Assert.Contains(setting, error.Message, StringComparison.Ordinal);
        Assert.DoesNotContain("made-up", error.Message, StringComparison.Ordinal);
    }

    /// <summary>No key for the other AI, and a database that does not answer: the money cannot be counted, so nobody is paid.</summary>
    [Fact]
    public async Task On_WithADatabaseThatDoesNotAnswer_ThePersonGetsTodaysAnswer()
    {
        var question = new { message = "My MOT says brake disc fractured", topic = "History" };
        await using var off = Server("false", key: "", database: "");
        await using var on = Server("true", "made-up", Nowhere);

        var today = await AskAsync(off, question);
        var answer = await AskAsync(on, question);

        Assert.Equal("Completed", answer.GetProperty("status").GetString());
        Assert.NotEqual(0, answer.GetProperty("citations").GetArrayLength());
        Assert.Equal(today.GetProperty("citations").GetRawText(), answer.GetProperty("citations").GetRawText());
    }

    private static WebApplicationFactory<Program> Server(string? isOn, string key, string database) =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            if (isOn is not null) builder.UseSetting("GuideSearch:IsOn", isOn);
            builder
                .UseSetting("Llm:ApiKey", string.Empty)
                .UseSetting("Embeddings:ApiKey", key)
                // Nothing may leave this computer.
                .UseSetting("Embeddings:Address", "http://127.0.0.1:1/v1")
                .UseSetting("ConnectionStrings:kerbscope", database);
        });

    private static async Task<JsonElement> AskAsync(WebApplicationFactory<Program> server, object question)
    {
        using var client = server.CreateClient();
        using var response = await client.PostAsJsonAsync("/v1/assistant/run", question);
        response.EnsureSuccessStatusCode();
        return await response.Content.ReadFromJsonAsync<JsonElement>();
    }
}
