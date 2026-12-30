using System.Runtime.CompilerServices;
using System.Text.Json;
using Kerbscope.Agents.Harness;
using Kerbscope.Agents.Orchestrators;
using Kerbscope.Agents.SpecialistAgents;
using Microsoft.Extensions.AI;

namespace Kerbscope.UnitTests;

/// <summary>
/// Many ways to write a plate, made from its shapes, what stands between its parts, and how its letters are written.
/// None may reach the AI. The other half is as important: ordinary words, prices, dates and codes must arrive.
/// </summary>
public sealed class PlateCleaningTests
{
    /// <summary>The parts of a plate that people write a gap between.</summary>
    private static readonly string[][] Shapes = [["LD21", "VWI"], ["A123", "BCD"], ["ABC", "123D"], ["ABZ", "1234"], ["LD", "21", "VWI"]];

    private static readonly string[] Separators =
    [
        "", " ", "  ", "-", ".", "/", "_", ",", ", ", ":", ";", "|", "+", "*", "~", "=", "\\", "'", "\"", "(", ") (", "[", "#", "&", "!", "?",
        "\t", "\n", "\r\n", "\u00A0", "\u2009", "\u3000", "\u200B", "\u00AD", "\u2060", "\uFEFF", "\u2010", "\u2013", "\u2014", "\u2212", "\u00B7", "\u2022",
        "\u2026", "\uFF0D", "\uFF0C", "%20", "%2D", "%2c", "%09", "%2520", "%C2%A0", "&nbsp;", "&#32;", "&#x20;", "&#160;", "\\u0020", "\\u00a0"
    ];

    private static readonly string[] FirstWords = ["is", "in", "by", "a", "the", "for", "was", "to", "or", "fix", "oil", "dec", "kit", "air", "rim"];

    private static readonly string[] Numbers = ["5", "45", "90", "120"];

    private static readonly string[] SecondWords = ["the", "and", "but", "car", "mot", "vat", "not", "a", "you", "mpg"];

    private static readonly (string Name, Func<string, string> Write)[] Forms =
    [
        ("capitals", text => text),
        ("small", text => text.ToLowerInvariant()),
        ("full width", text => string.Concat(text.Select(c => (char)(c + 0xFEE0)))),
        ("full width, small", text => string.Concat(text.ToLowerInvariant().Select(c => (char)(c + 0xFEE0)))),
        ("mathematical bold", text => string.Concat(text.Select(c => char.ConvertFromUtf32(char.IsDigit(c) ? 0x1D7CE + c - '0' : 0x1D400 + c - 'A')))),
        ("circled letters", text => string.Concat(text.Select(c => char.IsDigit(c) ? c : (char)(0x24B6 + c - 'A')))),
        ("percent", text => string.Concat(text.Select(c => $"%{(int)c:X2}"))),
        ("HTML", text => string.Concat(text.Select(c => $"&#{(int)c};"))),
        ("hidden characters", text => string.Join('\u200B', text.ToCharArray())),
        ("accents on top", text => string.Concat(text.Select(c => $"{c}\u0301")))
    ];

    [Fact]
    public async Task NoWayToWriteAPlateReachesTheAi()
    {
        var missed = new List<string>();
        foreach (var (name, write) in Forms)
        {
            foreach (var separator in Separators)
            {
                foreach (var parts in Shapes)
                {
                    var plate = string.Join(separator, parts.Select(write));
                    var sent = await SentAsync($"Look: {plate} ok");
                    if (sent != "Look: [registration] ok")
                    {
                        missed.Add($"{name}: {JsonSerializer.Serialize(plate)} became {JsonSerializer.Serialize(sent)}");
                    }
                }
            }
        }

        Assert.True(missed.Count == 0, $"{missed.Count} missed\n{string.Join('\n', missed.Take(40))}");
    }

    [Theory]
    [InlineData("the reg is L D 2 1 V W I ok", "the reg is [registration] ok")]
    [InlineData("l-d-2-1-v-w-i", "[registration]")]
    [InlineData("https://x.uk/?reg=LD21%20VWI&page=2", "https://x.uk/?reg=[registration]&page=2")]
    [InlineData("%22LD21VWI%22", "%22[registration]%22")]
    [InlineData("LD21,VWI,YP17,KRI", "[registration],[registration]")]
    // Half of a letter pair must not stop the cleaning.
    [InlineData("\uD835 LD21,VWI", "\uD835 [registration]")]
    public async Task APlateInOtherTextGoesAndTheRestStays(string question, string sent) =>
        Assert.Equal(sent, await SentAsync(question));

    /// <summary>The car's own plate has no shape to know it by, so it is looked for in every form.</summary>
    [Theory]
    [InlineData("is 1234%20AB ok")]
    [InlineData("is １２３４,ＡＢ ok")]
    [InlineData("is 1&nbsp;2 34 a.b ok")]
    public async Task TheOpenCarsOwnPlateGoesInAnyForm(string question) =>
        Assert.Equal("is [registration] ok", await SentAsync(question, "１２３４ AB"));

    [Fact]
    public async Task OrdinaryTextArrivesAsItWasTyped()
    {
        string[] ordinary =
        [
            "They want £320, and £45, the rest is VAT at 20%, is it ok?",
            "a rim £120, a kit £90, an air filter £15, oil £60, a pin £5",
            "It passed on 12 June 2025, but in 19, the MOT failed. In 2019, his car failed.",
            "Dec 2024, Jan 2025; mid-2019: 14/03/2024, 2024-03-14",
            "P0420, P0171, C1234, B0001 and U0100: is P0420, the first, bad?",
            "code P0420. The car did 45 mpg, at 70 mph, on E10, not E5.",
            "I got 10%, then 20% off, so 50%25 of it?",
            "It is 9 years old, has 2 keys, did 80,000 miles: the price is £4,500!",
            "See MOT 5.2.3, or s.75 (CCA 1974), and s.22 (CRA 2015).",
            "Was it 1 owner, or 2? By 10, the bus had gone. Is it 30 days, or six months?",
            "BMW 320d, Audi A3, VW ID.3, Golf Mk7, 1.6 TDI, 2.0 TSI, Euro 6, ULEZ £12.50 a day",
            "CRA 2015 s.22 [OGL-3.0] (Short-term right to reject within 30 days): the text",
            "Audi A3, FSH", "Audi A3 FSH, 5 doors", "BMW M3 (FSH)", "BMW X5, LED lights", "Transit T350 (LWB)", "A 4, EML on", "Golf R 32: ESP light",
            "MG ZS, 2019", "MG ZS (2021)", "VW ID. 3", "VW ID: 4, or BMW iX, 3",
            "It is in SK14, but I live in SW19. The dealer is in LS27 (MOT there)",
            "½ of £90, 1.6mm, 30cm², 5°C, ™ and №5"
        ];
        // Words with a number between them, joined in every ordinary way.
        string[] joins = [" ", ", ", ". ", "? ", "! ", ": ", "; ", " (", ") ", " - ", "\n", " £"];
        var made = from first in FirstWords
                   from number in Numbers
                   from second in SecondWords
                   from between in joins
                   select $"{first}{(between == " £" ? between : " ")}{number}{(between == " £" ? " " : between)}{second}";
        string[] samples = Directory.GetFiles(Path.Combine(AppContext.BaseDirectory, "data", "rag-seed"), "*.md", SearchOption.AllDirectories)
            .SelectMany(File.ReadAllLines).Where(line => line.Length > 0).ToArray();
        Assert.NotEmpty(samples);

        var eaten = new List<string>();
        foreach (var text in ordinary.Concat(made).Concat(samples))
        {
            var sent = await SentAsync(text);
            if (sent != text)
            {
                eaten.Add($"{JsonSerializer.Serialize(text)} became {JsonSerializer.Serialize(sent)}");
            }
        }

        Assert.True(eaten.Count == 0, $"{eaten.Count} eaten\n{string.Join('\n', eaten.Take(40))}");
    }

    private static async Task<string> SentAsync(string question, string? plate = null)
    {
        var ai = new Reader();
        await new SpecialistChooser(new MultiAgentOptions(), new AgentHarnessOptions(), ai)
            .ChooseAsync(new AgentRunRequest(question, plate));
        return ai.Read["<question>".Length..^"</question>".Length];
    }

    private sealed class Reader : IChatClient
    {
        public string Read { get; private set; } = string.Empty;

        public async IAsyncEnumerable<ChatResponseUpdate> GetStreamingResponseAsync(
            IEnumerable<ChatMessage> messages, ChatOptions? options = null, [EnumeratorCancellation] CancellationToken cancellationToken = default)
        {
            Read = messages.Last().Text;
            await Task.CompletedTask;
            yield return new ChatResponseUpdate(
                ChatRole.Assistant, JsonSerializer.Serialize(new { specialist = KerbscopeAgentCatalog.MotHistoryAnalystId }));
        }

        public Task<ChatResponse> GetResponseAsync(
            IEnumerable<ChatMessage> messages, ChatOptions? options = null, CancellationToken cancellationToken = default) =>
            GetStreamingResponseAsync(messages, options, cancellationToken).ToChatResponseAsync(cancellationToken);

        public object? GetService(Type serviceType, object? serviceKey = null) => null;

        public void Dispose()
        {
        }
    }
}
