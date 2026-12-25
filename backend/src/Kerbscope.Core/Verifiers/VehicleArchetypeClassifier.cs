namespace Kerbscope.Core.Verifiers;

/// <summary>
/// Deterministic UK Make/Model to 6-archetype body classifier (<c>hatchback</c>, <c>saloon</c>,
/// <c>suv</c>, <c>estate</c>, <c>coupe</c>, <c>van</c>, or <c>unknown</c>).
/// Used after DVSA MOT History merges the official model name onto a DVLA VES record.
/// </summary>
public static class VehicleArchetypeClassifier
{
    private static readonly string[] EstateKeywords =
    [
        "estate", "touring", "avant", "sportbrake", "shooting brake", "variant", "tourer", "allroad"
    ];

    private static readonly string[] CoupeKeywords =
    [
        "coupe", "coupé", "convertible", "cabriolet", "roadster", "spyder", "spider"
    ];

    private static readonly string[] VanKeywords =
    [
        "van", "panel", "combi", "pickup", "pick-up", "tipper", "dropside", "chassis cab"
    ];

    private static readonly string[] SuvModels =
    [
        "kuga", "puma", "ecosport", "edge", "mustang mach-e",
        "qashqai", "juke", "x-trail", "ariya",
        "tiguan", "t-roc", "t-cross", "touareg", "taigo", "id.4", "id.5",
        "tucson", "kona", "santa fe", "bayon", "ioniq 5",
        "sportage", "niro", "sorento", "stonic", "xceed", "ev6", "ev9",
        "rav4", "c-hr", "yaris cross", "corolla cross", "bz4x", "land cruiser",
        "xc40", "xc60", "xc90", "ex30", "ex90",
        "evoque", "velar", "discovery", "defender", "range rover", "freelander",
        "x1", "x2", "x3", "x4", "x5", "x6", "x7", "ix",
        "q2", "q3", "q4", "q5", "q7", "q8",
        "gla", "glb", "glc", "gle", "gls", "eqa", "eqb", "eqc",
        "ateca", "arona", "tarraco", "formentor",
        "karoq", "kodiaq", "kamiq", "enyaq",
        "2008", "3008", "5008", "mokka", "grandland", "crossland",
        "duster", "captur", "kadjar", "austral", "arkana", "countryman", "paceman",
        "cr-v", "hr-v", "zr-v", "cx-3", "cx-30", "cx-5", "cx-60",
        "outlander", "eclipse cross", "model y", "macan", "cayenne",
        "f-pace", "e-pace", "i-pace", "stelvio", "tonale", "zs", "hs", "atto 3"
    ];

    private static readonly string[] VanModels =
    [
        "transit", "tourneo", "vivaro", "combo", "movano", "astravan", "trafic", "kangoo", "master",
        "berlingo", "dispatch", "relay", "partner", "expert", "boxer",
        "caddy", "transporter", "crafter", "caravelle", "multivan", "id. buzz",
        "sprinter", "vito", "citan", "ducato", "doblo", "scudo", "talento",
        "proace", "hilux", "ranger", "l200", "navara", "amarok", "d-max", "nv200", "nv300", "nv400"
    ];

    private static readonly string[] EstateModels =
    [
        "v40", "v60", "v90", "outback", "levorg", "clubman"
    ];

    private static readonly string[] CoupeModels =
    [
        "tt", "mustang", "4 series", "2 series", "8 series", "z4", "mx-5", "mx5",
        "911", "cayman", "boxster", "718", "a5", "brz", "gr86", "gt86", "supra",
        "slk", "slc", "clk", "cle", "rc", "lc", "f-type", "alpine a110", "370z", "350z"
    ];

    private static readonly string[] SaloonModels =
    [
        "3 series", "bmw 316d", "bmw 316i", "bmw 318d", "bmw 318i", "bmw 320d", "bmw 320i",
        "bmw 325d", "bmw 325i", "bmw 328i", "bmw 330d", "bmw 330e", "bmw 330i",
        "bmw 335d", "bmw 335i", "bmw 340i", "bmw m340d", "bmw m340i",
        "5 series", "7 series", "c-class", "e-class", "s-class", "cla", "eqe", "eqs",
        "a4", "a6", "a8", "insignia", "mondeo", "passat", "arteon", "jetta",
        "octavia", "superb", "camry", "model 3", "model s", "giulia",
        "xe", "xf", "xj", "s60", "s90", "is", "es", "gs", "ls", "taycan", "seal", "ioniq 6"
    ];

    private static readonly string[] HatchbackModels =
    [
        "fiesta", "focus", "ka", "golf", "polo", "up", "id.3", "scirocco",
        "corsa", "astra", "adam", "clio", "megane", "zoe", "twingo", "sandero",
        "208", "308", "108", "207", "206", "c1", "c3", "c4", "ds3",
        "a1", "a3", "1 series", "a-class", "b-class",
        "yaris", "corolla", "aygo", "auris", "prius",
        "jazz", "civic", "i10", "i20", "i30", "picanto", "rio", "ceed",
        "fabia", "scala", "citigo", "ibiza", "leon", "mii", "born",
        "500", "panda", "punto", "tipo",
        "leaf", "micra", "note", "pulsar", "swift", "baleno", "ignis", "celerio",
        "mazda2", "mazda3", "mg3", "mg4", "dolphin", "ora"
    ];

    private static readonly string[] FallbackHatchbackTokens =
    [
        "mini", "cooper"
    ];

    private static readonly (string Archetype, string[] Models)[] ModelCatalog =
    [
        ("van", VanModels),
        ("suv", SuvModels),
        ("estate", EstateModels),
        ("coupe", CoupeModels),
        ("saloon", SaloonModels),
        ("hatchback", HatchbackModels),
    ];

    public static string Classify(string? make, string? model)
    {
        if (string.IsNullOrWhiteSpace(model) ||
            string.Equals(model.Trim(), "Unknown", StringComparison.OrdinalIgnoreCase))
        {
            return "unknown";
        }

        var normalizedModel = model.Trim().ToLowerInvariant();
        var combined = string.IsNullOrWhiteSpace(make)
            ? normalizedModel
            : $"{make.Trim().ToLowerInvariant()} {normalizedModel}";

        // 1. Explicit body-style descriptors on word boundaries always win
        //    (e.g. "OCTAVIA ESTATE", "3 SERIES TOURING", "A4 AVANT", "A5 COUPE"),
        //    while avoiding trim substrings like "AVANTGARDE".
        if (ContainsAnyWord(normalizedModel, EstateKeywords) || ContainsWord(normalizedModel, "sw"))
        {
            return "estate";
        }

        if (ContainsAnyWord(normalizedModel, CoupeKeywords))
        {
            return "coupe";
        }

        if (ContainsAnyWord(normalizedModel, VanKeywords))
        {
            return "van";
        }

        if (ContainsWord(normalizedModel, "saloon") || ContainsWord(normalizedModel, "sedan"))
        {
            return "saloon";
        }

        if (ContainsWord(normalizedModel, "hatchback"))
        {
            return "hatchback";
        }

        if (ContainsWord(normalizedModel, "suv") || ContainsWord(normalizedModel, "4x4"))
        {
            return "suv";
        }

        // 2. Match base model in normalizedModel first by earliest word position (then longest token),
        //    so base models like "FIESTA" beat trailing trim tokens like "EDGE" in "FIESTA EDGE",
        //    and specific multi-word models like "YARIS CROSS" beat "YARIS".
        var modelMatch = FindBestModelArchetype(normalizedModel);
        if (modelMatch is not null)
        {
            return modelMatch;
        }

        // 3. Fall back to combined make + model for make-qualified entries (e.g. "ALPINE A110"),
        //    and finally generic family tokens like "MINI" / "COOPER" once specific models
        //    such as Countryman or Clubman have been checked.
        var combinedMatch = FindBestModelArchetype(combined);
        if (combinedMatch is not null)
        {
            return combinedMatch;
        }

        return ContainsAnyWord(combined, FallbackHatchbackTokens) ? "hatchback" : "unknown";
    }

    private static string? FindBestModelArchetype(string text)
    {
        string? bestArchetype = null;
        var bestIndex = int.MaxValue;
        var bestLength = -1;

        foreach (var (archetype, models) in ModelCatalog)
        {
            foreach (var candidate in models)
            {
                var index = IndexOfWord(text, candidate);
                if (index < 0)
                {
                    continue;
                }

                if (index < bestIndex || (index == bestIndex && candidate.Length > bestLength))
                {
                    bestArchetype = archetype;
                    bestIndex = index;
                    bestLength = candidate.Length;
                }
            }
        }

        return bestArchetype;
    }

    private static bool ContainsAnyWord(string text, string[] keywords) =>
        keywords.Any(k => ContainsWord(text, k));

    private static bool ContainsWord(string text, string token) =>
        IndexOfWord(text, token) >= 0;

    private static int IndexOfWord(string text, string token)
    {
        var index = text.IndexOf(token, StringComparison.Ordinal);
        while (index >= 0)
        {
            var beforeOk = index == 0 || !char.IsLetterOrDigit(text[index - 1]);
            var afterIndex = index + token.Length;
            var afterOk = afterIndex == text.Length || !char.IsLetterOrDigit(text[afterIndex]);
            if (beforeOk && afterOk)
            {
                return index;
            }

            index = text.IndexOf(token, index + 1, StringComparison.Ordinal);
        }

        return -1;
    }
}
