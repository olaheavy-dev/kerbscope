using System.Diagnostics;
using Kerbscope.Agents.Llm;
using Xunit.Abstractions;

namespace Kerbscope.Evals;

/// <summary>
/// Gets the vectors of every passage and question from OpenAI, once for each model, and tries its three addresses (#668).
/// It stops at <see cref="LimitPounds"/> and prints no score. Needs the owner's approval.
/// </summary>
public sealed class PaidEmbeddingEvals(ITestOutputHelper output)
{
    private const decimal LimitPounds = 1m;
    private const int TimedCalls = 20;

    private static readonly (string Name, Uri Address)[] Addresses =
    [
        ("default", new("https://api.openai.com")),
        ("Europe", new("https://eu.api.openai.com")),
        ("United States", new("https://us.api.openai.com"))
    ];

    [PaidFact("evals-embeddings-paid")]
    public async Task SavesTheVectors()
    {
        var key = Environment.GetEnvironmentVariable("OPENAI_API_KEY");
        var folder = Environment.GetEnvironmentVariable("KERBSCOPE_VECTORS");
        Assert.False(string.IsNullOrWhiteSpace(key), "Set OPENAI_API_KEY in the shell first.");
        Assert.False(string.IsNullOrWhiteSpace(folder), "Run it with make evals-embeddings-paid.");
        using var http = new HttpClient { Timeout = TimeSpan.FromSeconds(60) };
        var client = new EmbeddingClient(http, key.Trim(), LimitPounds, new LlmOptions().DollarsPerPound);

        try
        {
            var open = new List<(string Name, Uri Address)>();
            foreach (var place in Addresses)
            {
                try
                {
                    await client.EmbedAsync(place.Address, EmbeddingClient.Small, ["worn brakes"]);
                    open.Add(place);
                    output.WriteLine($"{place.Name} ({place.Address.Host}): answered");
                }
                catch (HttpRequestException error)
                {
                    output.WriteLine($"{place.Name} ({place.Address.Host}): refused. {error.Message}");
                }
            }

            Assert.NotEmpty(open);
            var texts = EmbeddingTrialData.Texts();
            Directory.CreateDirectory(folder);
            foreach (var model in EmbeddingTrialData.Models)
            {
                var before = client.SpentPounds;
                var vectors = await client.EmbedAsync(open[0].Address, model, texts);
                EmbeddingVectors.From(model, texts.Zip(vectors)).Save(Path.Combine(folder, $"{model}.json"));
                output.WriteLine($"{model}: {texts.Count} texts, £{client.SpentPounds - before:0.000000} before VAT");

                foreach (var (name, address) in open)
                {
                    var times = new List<double>();
                    before = client.SpentPounds;
                    foreach (var question in EmbeddingTrialData.ToChooseWith().Take(TimedCalls))
                    {
                        var watch = Stopwatch.StartNew();
                        await client.EmbedAsync(address, model, [EmbeddingTrial.Typed(question)]);
                        times.Add(watch.Elapsed.TotalMilliseconds);
                    }

                    times.Sort();
                    output.WriteLine($"{model}, {name}: {TimedCalls} questions one by one, middle {times[TimedCalls / 2]:0} ms, slowest {times[^1]:0} ms, £{(client.SpentPounds - before) / TimedCalls:0.000000000} each");
                }
            }
        }
        finally
        {
            output.WriteLine($"Spent: £{client.SpentPounds:0.000000} before VAT");
        }
    }
}
