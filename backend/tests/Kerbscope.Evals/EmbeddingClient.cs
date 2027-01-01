using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Kerbscope.Agents.Llm;

namespace Kerbscope.Evals;

/// <summary>
/// Asks OpenAI for embeddings in the trial of #668, and makes no call that could pass its own spending limit. The app does not
/// use it: step 6 (#671) builds the metered generator for the app.
/// </summary>
public sealed partial class EmbeddingClient(HttpClient http, string apiKey, decimal limitPounds, decimal dollarsPerPound)
{
    public const string Small = "text-embedding-3-small";
    public const string Large = "text-embedding-3-large";

    /// <summary>The same for both models, so that they differ only in quality. A pgvector index takes at most 2,000.</summary>
    public const int Numbers = 1536;

    /// <summary>OpenAI takes up to 2,048 texts and 300,000 tokens in one request. Our texts are short.</summary>
    private const int MostTexts = 100;

    /// <summary>Dollars for a million tokens, seen on 1 January 2027: https://developers.openai.com/api/docs/pricing</summary>
    private static readonly Dictionary<string, AiPrice> Prices = new(StringComparer.Ordinal)
    {
        [Small] = new(0.02m, 0m),
        [Large] = new(0.13m, 0m)
    };

    /// <summary>What the calls cost so far. A call that failed counts at the most that it could cost.</summary>
    public decimal SpentPounds { get; private set; }

    public async Task<IReadOnlyList<float[]>> EmbedAsync(Uri address, string model, IReadOnlyList<string> texts, CancellationToken ct = default)
    {
        if (texts.FirstOrDefault(text => PromptPrivacy.RedactRegistration(text, null) != text) is not null)
        {
            throw new InvalidOperationException("A text holds a number plate, so nothing was sent.");
        }

        var vectors = new List<float[]>();
        foreach (var batch in texts.Chunk(MostTexts))
        {
            // A token is at least one byte, so this is more than the call can cost.
            var most = Prices[model].Pounds(batch.Sum(text => Encoding.UTF8.GetByteCount(text) + 8L), 0, dollarsPerPound);
            if (SpentPounds + most > limitPounds)
            {
                throw new InvalidOperationException($"The next call could pass the limit of £{limitPounds}, so it was not made.");
            }

            SpentPounds += most;
            using var request = new HttpRequestMessage(HttpMethod.Post, new Uri(address, "/v1/embeddings"));
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", apiKey);
            request.Content = JsonContent.Create(new { model, input = batch, dimensions = Numbers, encoding_format = "float" });
            using var response = await http.SendAsync(request, ct);
            var body = await response.Content.ReadAsStringAsync(ct);
            if (!response.IsSuccessStatusCode)
            {
                throw new HttpRequestException($"{(int)response.StatusCode}: {Reason(body)}", null, response.StatusCode);
            }

            using var json = JsonDocument.Parse(body);
            var tokens = json.RootElement.GetProperty("usage").GetProperty("prompt_tokens").GetInt64();
            SpentPounds += Prices[model].Pounds(tokens, 0, dollarsPerPound) - most;
            vectors.AddRange(json.RootElement.GetProperty("data").EnumerateArray()
                .OrderBy(item => item.GetProperty("index").GetInt32())
                .Select(item => item.GetProperty("embedding").EnumerateArray().Select(number => number.GetSingle()).ToArray()));
        }

        return vectors.Count == texts.Count
            ? vectors
            : throw new InvalidOperationException($"{texts.Count} texts were sent and {vectors.Count} vectors came back.");
    }

    /// <summary>The service's own words, without the part of the key that it can repeat.</summary>
    private static string Reason(string body)
    {
        try
        {
            using var json = JsonDocument.Parse(body);
            body = json.RootElement.GetProperty("error").GetProperty("message").GetString() ?? "no reason";
        }
        catch (Exception error) when (error is JsonException or KeyNotFoundException or InvalidOperationException)
        {
            body = "an answer that is not OpenAI's usual error";
        }

        return KeyRegex().Replace(body, "[key]");
    }

    [GeneratedRegex(@"\bsk-\S+")]
    private static partial Regex KeyRegex();
}
