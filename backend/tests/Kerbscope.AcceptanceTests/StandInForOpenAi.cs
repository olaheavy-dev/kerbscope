using System.Net.Http.Json;
using System.Text.Json;
using Kerbscope.Agents.Llm;
using Kerbscope.Core.Rag;
using Kerbscope.Infrastructure.Rag;

namespace Kerbscope.AcceptanceTests;

/// <summary>Each passage has a direction of its own, which its fixed question shares. Any other text has that of road tax.</summary>
internal sealed class StandInForOpenAi : HttpMessageHandler
{
    private static readonly string Folder = Path.Combine(AppContext.BaseDirectory, "data", "rag-seed");
    private static readonly List<RagDocumentChunk> Passages = [.. new SeedCorpusKnowledgeStore(Folder).Passages];
    private static readonly Dictionary<string, string> Questions =
        FixedQuestion.Read(Folder).ToDictionary(item => item.Question, item => item.Section, StringComparer.Ordinal);

    public int Calls { get; private set; }
    public List<string> Texts { get; } = [];

    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        Calls++;
        var body = JsonElement.Parse(await request.Content!.ReadAsStringAsync(cancellationToken));
        var texts = body.GetProperty("input").EnumerateArray().Select(text => text.GetString()!).ToList();
        Texts.AddRange(texts);
        var data = texts.Select((text, index) => new { @object = "embedding", index, embedding = Numbers(text) });
        return new()
        {
            Content = JsonContent.Create(new { @object = "list", data, model = "m", usage = new { prompt_tokens = 7, total_tokens = 7 } })
        };
    }

    private static string Numbers(string text)
    {
        var place = Passages.FindIndex(passage => EmbeddingText.Of(passage) == text);
        if (place < 0) place = Passages.FindIndex(passage => passage.SectionRef == Questions.GetValueOrDefault(text, "UK-VED-V149"));
        var numbers = new float[EmbeddingOptions.Numbers];
        numbers[place] = 1f;
        return Convert.ToBase64String(numbers.SelectMany(BitConverter.GetBytes).ToArray());
    }
}
