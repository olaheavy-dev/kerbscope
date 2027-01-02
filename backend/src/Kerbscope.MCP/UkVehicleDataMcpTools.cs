using System.ComponentModel;
using Kerbscope.Core.Interfaces;
using Kerbscope.Core.Models;
using Kerbscope.Core.Rag;
using Kerbscope.Core.Verifiers;
using Kerbscope.Infrastructure.GovUk;
using ModelContextProtocol.Server;

namespace Kerbscope.MCP;

/// <summary>
/// MCP tool group for uk-vehicle-data-mcp: live/mock DVLA VES v1, DVSA MOT History v6,
/// seeded OBD-II diagnostic codes, and grounded UK automotive knowledge search.
/// </summary>
[McpServerToolType]
public sealed class UkVehicleDataMcpTools(
    IDvlaVesClient dvlaClient,
    IDvsaMotClient dvsaClient,
    DvlaVesOptions dvlaOptions,
    DvsaMotOptions dvsaOptions,
    IRagKnowledgeStore knowledgeStore,
    TimeProvider? timeProvider = null,
    IGuideSearch? guideSearch = null)
{
    private const string OglAttribution = "Open Government Licence v3.0 (https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/)";

    [McpServerTool(
        Name = "dvla_ves_lookup",
        Title = "Look up UK vehicle details via DVLA VES",
        ReadOnly = true,
        Destructive = false,
        Idempotent = true,
        OpenWorld = false,
        UseStructuredContent = true)]
    [Description("Look up official UK DVLA Vehicle Enquiry Service (VES) v1 vehicle details (make, fuel type, Euro emissions status, CO2, engine capacity, tax and MOT status) by UK registration plate.")]
    public async Task<DvlaLookupToolResult> DvlaVesLookupAsync(
        [Description("UK vehicle registration number, with or without the space.")] string registrationNumber,
        CancellationToken cancellationToken = default)
    {
        var normalised = JevVerifiers.NormaliseRegistration(registrationNumber ?? string.Empty);
        var anyLive = dvlaOptions.IsConfigured || dvsaOptions.IsConfigured;
        var source = dvlaOptions.IsConfigured
            ? (dvlaOptions.UsesTestCars ? "live-uat" : "live-production")
            : (anyLive ? "unconfigured" : "mock");

        if (string.IsNullOrWhiteSpace(normalised))
        {
            return new DvlaLookupToolResult(false, null, source, OglAttribution, "A valid UK vehicle registration number is required.");
        }

        DvlaVehicleRecord? vehicle;
        try
        {
            vehicle = await dvlaClient.LookupVehicleAsync(normalised, cancellationToken);
        }
        catch (ProviderException error)
        {
            return new DvlaLookupToolResult(false, null, source, OglAttribution, error.Message);
        }

        if (vehicle is null)
        {
            return new DvlaLookupToolResult(false, null, source, OglAttribution, "We could not find that number plate. Check it and try again.");
        }

        return new DvlaLookupToolResult(true, vehicle, source, OglAttribution, null);
    }

    [McpServerTool(
        Name = "dvsa_mot_history",
        Title = "Fetch UK MOT test history via DVSA",
        ReadOnly = true,
        Destructive = false,
        Idempotent = true,
        OpenWorld = false,
        UseStructuredContent = true)]
    [Description("Fetch official UK DVSA MOT History v6 test records, odometer readings, and defects by UK registration plate (24-hour cached with OAuth 2.0 token caching).")]
    public async Task<DvsaMotHistoryToolResult> DvsaMotHistoryAsync(
        [Description("UK vehicle registration number, with or without the space.")] string registrationNumber,
        CancellationToken cancellationToken = default)
    {
        var normalised = JevVerifiers.NormaliseRegistration(registrationNumber ?? string.Empty);
        var anyLive = dvlaOptions.IsConfigured || dvsaOptions.IsConfigured;
        var source = dvsaOptions.IsConfigured ? "live" : (anyLive ? "unconfigured" : "mock");

        if (string.IsNullOrWhiteSpace(normalised))
        {
            return new DvsaMotHistoryToolResult(false, null, 0, source, OglAttribution, "A valid UK vehicle registration number is required.");
        }

        if (source == "unconfigured")
        {
            return new DvsaMotHistoryToolResult(false, null, 0, source, OglAttribution, "DVSA MOT History provider is not configured.");
        }

        DvsaMotProfile? profile;
        try
        {
            profile = await dvsaClient.GetVehicleMotProfileAsync(normalised, cancellationToken);
        }
        catch (ProviderException error)
        {
            return new DvsaMotHistoryToolResult(false, null, 0, "unavailable", OglAttribution, error.Message);
        }

        if (profile is null)
        {
            return new DvsaMotHistoryToolResult(false, null, 0, source, OglAttribution, "MOT history not found for the requested registration.");
        }

        return new DvsaMotHistoryToolResult(true, profile, profile.Tests.Count, source, OglAttribution, null);
    }

    [McpServerTool(
        Name = "lookup_obd_code",
        Title = "Look up OBD-II diagnostic trouble code",
        ReadOnly = true,
        Destructive = false,
        Idempotent = true,
        OpenWorld = false,
        UseStructuredContent = true)]
    [Description("Look up a standard SAE J2012 / ISO 15031-6 OBD-II diagnostic trouble code (for example P0420, P0300, P2002) with grounded DVSA MOT manual evidence where available.")]
    public async Task<ObdLookupToolResult> LookupObdCodeAsync(
        [Description("Standard 5-character OBD-II code, for example P0420 or P2002.")] string code,
        CancellationToken cancellationToken = default)
    {
        var normalised = ObdCodeCatalog.NormaliseCode(code ?? string.Empty);
        if (string.IsNullOrWhiteSpace(normalised))
        {
            return new ObdLookupToolResult(false, null, null, "An OBD-II diagnostic code is required.");
        }

        var entry = ObdCodeCatalog.Lookup(normalised);
        if (entry is null)
        {
            return new ObdLookupToolResult(false, null, null, $"Fault code {normalised} is not in Kerbscope's list of fault codes.");
        }

        ObdMotEvidenceDto? motEvidence = null;
        if (!string.IsNullOrWhiteSpace(entry.MotManualSectionRef))
        {
            var motHits = await knowledgeStore.SearchAsync(
                new RagSearchRequest(entry.MotManualSectionRef, RagCollection.MotManual, TopK: 5),
                cancellationToken);

            var exactHit = motHits.FirstOrDefault(h =>
                string.Equals(h.Chunk.SectionRef, entry.MotManualSectionRef, StringComparison.OrdinalIgnoreCase));

            if (exactHit is not null)
            {
                motEvidence = new ObdMotEvidenceDto(
                    exactHit.Chunk.SectionRef,
                    exactHit.Chunk.Title,
                    PassageWords.WithoutMarkdown(exactHit.Chunk.Content),
                    exactHit.Citation,
                    exactHit.Chunk.Where is { } where ? PassageWords.WithoutMarkdown(where) : null);
            }
        }

        return new ObdLookupToolResult(true, entry, motEvidence, null);
    }

    [McpServerTool(
        Name = "search_uk_knowledge",
        Title = "Search UK automotive legal and MOT knowledge base",
        ReadOnly = true,
        Destructive = false,
        Idempotent = true,
        OpenWorld = false,
        UseStructuredContent = true)]
    [Description("Run grounded hybrid RRF retrieval over Kerbscope's OGL 3.0 UK automotive corpus (Consumer Rights Act 2015, DVSA MOT Inspection Manual, ULEZ/CAZ rules, and Motor Ombudsman codes) with exact citations.")]
    public async Task<KnowledgeSearchToolResult> SearchForOtherAgentsAsync(
        [Description("Focused UK automotive question or search query.")] string query,
        [Description("Number of grounded passages to return, from 1 through 10.")] int topK = 3,
        CancellationToken cancellationToken = default)
    {
        var result = await SearchUkKnowledgeAsync(query, topK, cancellationToken);
        return result with { Hits = [.. result.Hits.Select(WithoutMarkdown)] };
    }

    /// <summary>Another program shows no Markdown, so it gets each address in brackets. Our page makes links of it.</summary>
    private static KnowledgeHitDto WithoutMarkdown(KnowledgeHitDto hit) => hit with
    {
        Content = PassageWords.WithoutMarkdown(hit.Content),
        Where = hit.Where is { } where ? PassageWords.WithoutMarkdown(where) : null,
        ShortWords = hit.ShortWords?.Select(part => part with { Words = PassageWords.WithoutMarkdown(part.Words) }).ToArray()
    };

    /// <summary>The same search for our own chat, with its Markdown links.</summary>
    public async Task<KnowledgeSearchToolResult> SearchUkKnowledgeAsync(
        string query,
        int topK = 3,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(query))
        {
            return new KnowledgeSearchToolResult(string.Empty, [], "A search query is required.");
        }

        var boundedTopK = Math.Clamp(topK, 1, 10);
        return Result(query, await knowledgeStore.SearchAsync(new RagSearchRequest(query.Trim(), TopK: boundedTopK), cancellationToken));
    }

    /// <summary>
    /// For a person's own question in our chat, and for nothing else, because it can pay for each question (#671). With the
    /// new search switched off, it is today's search.
    /// </summary>
    /// <param name="everyPart">When an AI wrote the question (#673). Only the person's own words may leave a part of a passage out.</param>
    public async Task<KnowledgeSearchToolResult> SearchForAPersonAsync(
        string question, string withoutPlate, int topK, CancellationToken ct, bool everyPart = false)
    {
        var found = guideSearch is null || string.IsNullOrWhiteSpace(question)
            ? await SearchUkKnowledgeAsync(question, topK, ct)
            : Result(question, await guideSearch.SearchAsync(question.Trim(), withoutPlate.Trim(), topK, ct));
        return everyPart ? found with { Hits = [.. found.Hits.Select(WithEveryPart)] } : found;
    }

    /// <summary>The searches that an AI of ours wrote for one question (#674), each with its own hits and with every part of a guide.</summary>
    /// <param name="withoutPlates">Texts with every number plate hidden.</param>
    public async Task<IReadOnlyList<KnowledgeSearchToolResult>> SearchAllForAPersonAsync(IReadOnlyList<string> withoutPlates, int topK, CancellationToken ct)
    {
        string[] texts = [.. withoutPlates.Select(text => text.Trim()).Where(text => text.Length > 0)];
        var found = guideSearch is null
            ? await Task.WhenAll(texts.Select(text => SearchUkKnowledgeAsync(text, topK, ct)))
            : [.. (await guideSearch.SearchAllAsync(texts, topK, ct)).Zip(texts, (hits, text) => Result(text, hits))];
        return [.. found.Select(result => result with { Hits = [.. result.Hits.Select(WithEveryPart)] })];
    }

    /// <summary>"Is it legal?" after "2 mm of tread and a lump": words about the tread alone would sound like an all clear.</summary>
    private KnowledgeHitDto WithEveryPart(KnowledgeHitDto hit) => hit with
    {
        ShortWords = PassageWords.For(string.Empty, hit.Parts ?? [], JevVerifiers.GetUkToday(timeProvider))
    };

    private KnowledgeSearchToolResult Result(string query, IReadOnlyList<RagSearchHit> results)
    {
        var today = JevVerifiers.GetUkToday(timeProvider);
        // When only a word such as "missing" found a passage, those below it fit the question even less.
        var fitting = results.TakeWhile(r => query.Contains(r.Chunk.SectionRef, StringComparison.OrdinalIgnoreCase) || !ShortPart.IsOnlyAHappening(query, r.Chunk.ShortParts));
        var hits = fitting.Select(r => HitOf(r.Chunk, r.Score, r.Citation, PassageWords.For(query, r.Chunk.ShortParts, today))).ToList();

        return new KnowledgeSearchToolResult(query.Trim(), hits, null);
    }

    private static KnowledgeHitDto HitOf(RagDocumentChunk chunk, double score, RagCitation citation, IReadOnlyList<PassageWords>? words) => new(
        chunk.SectionRef, chunk.Collection.ToString(), chunk.Title, chunk.Content, score, citation, words, chunk.Where, chunk.SearchText, chunk.ShortParts);
}
