using Kerbscope.Agents.Finding;
using Kerbscope.Agents.Harness;
using Kerbscope.Core.Rag;
using Kerbscope.Infrastructure.GovUk;
using Kerbscope.Infrastructure.Persistence;
using Kerbscope.Infrastructure.Providers;
using Kerbscope.Infrastructure.Rag;

namespace Kerbscope.UnitTests;

/// <summary>Which guides the AI gets when the search goes first (#674). What it does with them is the same for every way.</summary>
public sealed class FoundGuideReaderTests
{
    private const string Tyres = "MOT 5.2.3";
    private const string Brakes = "MOT 1.1.14";
    private const string Law = "CRA 2015 s.23";

    [Fact]
    public async Task AFollowUp_IsSearchedAlone_AndAfterEachEarlierQuestion_TheNewestFirst()
    {
        var search = new Search(text => text.Contains("lump", StringComparison.Ordinal) ? [Tyres] : text.Contains("discs", StringComparison.Ordinal) ? [Brakes, Tyres] : []);

        var found = await FindAsync(search, "is that dangerous", ["a lump in my tyre", "my discs are worn"]);

        Assert.Equal(["is that dangerous", "my discs are worn is that dangerous", "a lump in my tyre is that dangerous"], search.Searched);
        Assert.Equal([Brakes, Tyres], found);
    }

    [Fact]
    public async Task NoPlateIsSent_InAnyOfTheSearches()
    {
        var search = new Search(_ => []);

        await FindAsync(search, "is LD21 VWI safe", ["what about LD21 VWI"], "LD21 VWI");

        Assert.Equal(2, search.Searched.Count);
        Assert.All(search.Searched, text => Assert.DoesNotContain("VWI", text, StringComparison.OrdinalIgnoreCase));
    }

    /// <summary>It is left out before the count, or law that may not show would push out a guide that may.</summary>
    [Fact]
    public async Task BuyerRightsLaw_TakesNoPlace_UnlessItMayShow()
    {
        var search = new Search(_ => [Law, Tyres]);

        Assert.Equal([Tyres], await FindAsync(search, "can I reject it", []));
        Assert.Equal([Law, Tyres], await FindAsync(search, "can I reject it", [], mayShowRights: true));
    }

    [Fact]
    public async Task TheAiGets_NoMoreThanTheMost()
    {
        var all = Seed.Passages.Select(passage => passage.SectionRef).ToArray();

        var found = await FindAsync(new Search(_ => all), "anything", ["something"], mayShowRights: true);

        Assert.Equal(all.Take(FoundGuideReader.MostGuides), found);
    }

    private static SeedCorpusKnowledgeStore Seed { get; } = new(Path.Combine(AppContext.BaseDirectory, "data", "rag-seed"));

    private static async Task<IEnumerable<string>> FindAsync(
        Search search, string question, string[] earlier, string? car = null, bool mayShowRights = false)
    {
        var cars = new MockVehicleDataProvider(TimeProvider.System);
        var request = new AgentRunRequest(question, car, History: [.. earlier.Select(text => new EarlierQuestion(text, RegistrationNumber: car))]);
        var (guides, oneFailed) = await FoundGuideReader.SearchAsync(
            new(cars, cars, new DvlaVesOptions(), new DvsaMotOptions(), Seed, guideSearch: search), new(request, [], mayShowRights, MayLookUpCodes: true), CancellationToken.None);
        Assert.False(oneFailed);
        return guides.Select(guide => guide.SectionRef);
    }

    private sealed class Search(Func<string, string[]> finds) : IGuideSearch
    {
        public List<string> Searched { get; } = [];

        public Task<IReadOnlyList<RagSearchHit>> SearchAsync(string question, string withoutPlate, int topK, CancellationToken ct)
        {
            Searched.Add(withoutPlate);
            return Task.FromResult<IReadOnlyList<RagSearchHit>>([.. finds(withoutPlate)
                .Select(section => Seed.Passages.Single(passage => passage.SectionRef == section))
                .Select((passage, place) => new RagSearchHit(passage, 1, 0, place + 1, new(passage.SectionRef, passage.Title, passage.CanonicalUrl, passage.Licence)))]);
        }
    }
}
