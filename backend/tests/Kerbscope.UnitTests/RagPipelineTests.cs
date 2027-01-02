using Kerbscope.Core.Models;
using Kerbscope.Core.Rag;
using Kerbscope.Core.Verifiers;
using Kerbscope.Infrastructure.Rag;

namespace Kerbscope.UnitTests;

public sealed class RagPipelineTests
{
    private static SeedCorpusKnowledgeStore CreateSeedStore() =>
        new(Path.Combine(AppContext.BaseDirectory, "data", "rag-seed"));

    [Fact]
    public void MarkdownRagChunker_ParsesSectionsAndProducesDeterministicHash()
    {
        const string sample = """
            ---
            source_id: ukpga-2015-15
            collection: Statutes
            canonical_url: https://www.legislation.gov.uk/ukpga/2015/15/contents
            licence: OGL-3.0
            effective_date: 2015-10-01
            ---

            ## [CRA 2015 s.22] Short-term right to reject

            Full refund within 30 days of delivery.
            """;

        var first = MarkdownRagChunker.ParseDocument(sample);
        var second = MarkdownRagChunker.ParseDocument(sample);

        Assert.Single(first);
        Assert.Equal("CRA 2015 s.22", first[0].SectionRef);
        Assert.Equal(RagCollection.Statutes, first[0].Collection);
        Assert.Equal("OGL-3.0", first[0].Licence);
        Assert.Equal(first[0].ContentHash, second[0].ContentHash);
        Assert.Equal(64, first[0].ContentHash.Length);
    }

    [Fact]
    public void HybridRrfRanker_ComputesExpectedReciprocalRankFusionScore()
    {
        var score = HybridRrfRanker.ComputeRrfScore(lexicalRank: 1, semanticRank: 1, k: 60);
        Assert.Equal(2.0 / 61.0, score, precision: 10);
    }

    [Fact]
    public void SeedCorpusKnowledgeStore_LoadsAllExpectedCollections()
    {
        var store = CreateSeedStore();
        Assert.True(store.ChunkCount >= 16);
    }

    [Fact]
    public async Task TheTyrePassageFollowsManualSection523AndLinksToIt()
    {
        var hits = await CreateSeedStore().SearchAsync(new RagSearchRequest("tyre tread depth cord exposure", TopK: 2));

        var tyre = Assert.Single(hits, h => h.Chunk.SectionRef == "MOT 5.2.3");
        Assert.Equal(
            "https://www.gov.uk/guidance/mot-inspection-manual-for-private-passenger-and-light-commercial-vehicles/5-axles-wheels-tyres-and-suspension",
            tyre.Citation.CanonicalUrl);
        Assert.Contains("is a Dangerous defect (5.2.3(e))", tyre.Chunk.Content, StringComparison.Ordinal);
        Assert.Contains("cords exposed or damaged, is a Dangerous defect (5.2.3(d)(ii))", tyre.Chunk.Content, StringComparison.Ordinal);
        Assert.Contains("is a Major defect (5.2.3(d)(i))", tyre.Chunk.Content, StringComparison.Ordinal);
        Assert.Contains("more than 25 mm or 10% of the section width, whichever is greater", tyre.Chunk.Content, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Section1114SaysOnlyWhatTheManualSaysAboutBrakeDiscs()
    {
        // The manual names no advisory for a disc or drum. A tester's choice of "advisory" is in its introduction (18).
        var brakes = Assert.Single(await CreateSeedStore().SearchAsync(new RagSearchRequest("brake defect 1.1.14", TopK: 1))).Chunk;

        Assert.Equal("MOT 1.1.14", brakes.SectionRef);
        Assert.DoesNotContain("advisory", brakes.Content, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("scored", brakes.Content, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("must be significantly worn before", brakes.Content, StringComparison.Ordinal);
        Assert.Contains("manufacturer's recommended limits is not a reason in itself", brakes.Content, StringComparison.Ordinal);
        Assert.Contains("significantly and obviously worn is a Major defect", brakes.Content, StringComparison.Ordinal);
        Assert.Contains("insecure, fractured or otherwise likely to fail is a Dangerous defect", brakes.Content, StringComparison.Ordinal);
        Assert.Contains("A missing one is Dangerous too.", brakes.Content, StringComparison.Ordinal);
        Assert.Contains("contaminated with oil or grease is Major.", brakes.Content, StringComparison.Ordinal);
        // The manual does not say when you may drive. GOV.UK does, so the sentence names it.
        Assert.Contains("The GOV.UK page about MOT results says that a car with a dangerous problem must be repaired before you can drive it.", brakes.Content, StringComparison.Ordinal);
    }

    [Fact]
    public async Task TheReturnPassageCountsThirtyDaysFromWhenBothHaveHappened()
    {
        var passage = Assert.Single(await CreateSeedStore().SearchAsync(new RagSearchRequest("CRA 22", TopK: 1))).Chunk;

        // Section 22(3): "30 days beginning with the first day after these have all happened".
        Assert.Equal("CRA 2015 s.22", passage.SectionRef);
        Assert.Contains("a full refund within 30 days.\n\nThe 30 days start on the day after both of these have happened: the car has been delivered, and the buyer owns it (on hire purchase, has possession of it).", passage.Content, StringComparison.Ordinal);
        Assert.Contains("the waiting period pauses the 30-day clock", passage.Content, StringComparison.Ordinal);

        // The rights check counts the same way: day 1 is the day after, so day 30 is 30 days later.
        var received = new DateOnly(2026, 3, 10);
        Assert.Equal(received.AddDays(30), CheckDealerSale(received, received).LastDayToReject);
    }

    [Fact]
    public async Task TheFaultPassageCountsSixMonthsFromTheDayOfDelivery()
    {
        var passage = Assert.Single(await CreateSeedStore().SearchAsync(new RagSearchRequest("CRA 19", TopK: 1))).Chunk;

        // Section 19(14) and (15): "six months beginning with the day on which the goods were delivered". Section 19(14)
        // names only the rights in 19(3)(b) and (c) and 19(4), so it leaves out the 30-day right.
        Assert.Equal("CRA 2015 s.19", passage.SectionRef);
        Assert.Contains("In a vehicle bought from a trader, a fault that appears within six months, counted from the day of delivery, is treated as present at delivery, unless it is shown that it was not or this does not fit the kind of fault, such as normal wear.\n\nThis helps with a repair, a replacement, a price reduction or the final right to reject. It does not apply to the 30-day right to reject.", passage.Content, StringComparison.Ordinal);

        // The rights check counts the same way: a fault on the first day has this help, and the day of delivery is day 1.
        var received = new DateOnly(2026, 3, 10);
        var report = CheckDealerSale(received, received.AddDays(60));
        Assert.Equal(CraTier.SixMonthRepairOrReplace, report.Tier);
        Assert.Equal(new DateOnly(2026, 9, 9), report.LastDayOfSixMonths);
    }

    [Fact]
    public async Task TheRepairPassageSaysOnlyWhatSection23Says()
    {
        var passage = Assert.Single(await CreateSeedStore().SearchAsync(new RagSearchRequest("CRA 23", TopK: 1))).Chunk;

        Assert.Equal("CRA 2015 s.23", passage.SectionRef);
        Assert.Equal("Right to repair or replacement", passage.Title);
        Assert.Equal("Under Section 23, the consumer can require the trader to repair or replace the vehicle free of charge, within a reasonable time, and without significant inconvenience.", passage.SearchText);
    }

    // GOV.UK lists Birmingham and Bristol as class D, the only class with private cars. Sheffield is class C (#605).
    [Fact]
    public async Task TheZonePassageNamesOnlyTheZonesThatChargePrivateCars()
    {
        var passage = Assert.Single(await CreateSeedStore().SearchAsync(new RagSearchRequest("Clean Air Zone ULEZ Euro 6 diesel", RagCollection.UkRules, TopK: 1))).Chunk;

        Assert.Equal("UK-CAZ-EURO", passage.SectionRef);
        Assert.StartsWith("In England, only the Birmingham and Bristol Clean Air Zones charge private cars. London's Ultra Low Emission Zone (ULEZ) and the Scottish Low Emission Zones (Glasgow, Edinburgh, Dundee and Aberdeen) also have emissions rules for private cars. In central London, the Congestion Charge is separate from the ULEZ charge.\n\nPetrol cars generally require Euro 4", passage.Content, StringComparison.Ordinal);
        Assert.DoesNotContain("Sheffield", passage.Content, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("(https://vehicleemissionscheck.service.gov.scot/)", passage.Content, StringComparison.Ordinal);
        Assert.DoesNotContain("lowemissionzones.scot", passage.Content, StringComparison.OrdinalIgnoreCase);
    }

    // GOV.UK says nothing about how long a mark stays, the price of the car, or repair cost and market value (#606).
    [Fact]
    public async Task TheWriteOffPassageSaysOnlyWhatGovUkSaysAboutCategoriesSAndN()
    {
        var passage = Assert.Single(await CreateSeedStore().SearchAsync(new RagSearchRequest("Category S structural insurance write-off", RagCollection.UkRules, TopK: 1))).Chunk;

        Assert.Equal("UK-WRITEOFF-CAT", passage.SectionRef);
        Assert.EndsWith("Category A and Category B cannot be repaired. Category S can be repaired after structural damage, and Category N after damage that is not structural. Either can be used again if it is repaired to a roadworthy condition. DVLA records Category S in the log book (V5C).", passage.SearchText, StringComparison.Ordinal);
        Assert.All(["market value", "permanently", "resale"], old => Assert.DoesNotContain(old, passage.Content, StringComparison.OrdinalIgnoreCase));
    }

    // Adverts say "Cat S", so the heading of the note does too.
    [Theory]
    [InlineData("advert says cat s, what is that")]
    [InlineData("does a cat n car lose value")]
    public async Task TheShortNameOfAWriteOffCategoryFindsTheNoteFirst(string question)
    {
        var passage = Assert.Single(await CreateSeedStore().SearchAsync(new RagSearchRequest(question, TopK: 1))).Chunk;

        Assert.Equal("UK-WRITEOFF-CAT", passage.SectionRef);
    }

    [Fact]
    public void NoPassageOfTheActCountsTheDaysInTheOldWay()
    {
        var file = Path.Combine(AppContext.BaseDirectory, "data", "rag-seed", "statutes", "consumer-rights-act-2015.md");
        var passages = MarkdownRagChunker.ParseDocument(File.ReadAllText(file));

        Assert.Equal(["CRA 2015 s.9", "CRA 2015 s.19", "CRA 2015 s.22", "CRA 2015 s.23", "CRA 2015 s.24"], passages.Select(p => p.SectionRef));
        Assert.All(passages, p =>
        {
            // The first six months count from the day of delivery (section 19(14)), and the 30 days from when both have happened (22(3)).
            Assert.DoesNotContain("after 30 days", p.Content, StringComparison.OrdinalIgnoreCase);
            Assert.DoesNotContain("delivery or transfer of ownership", p.Content, StringComparison.OrdinalIgnoreCase);
        });
    }

    // The chat shows two passages, so a section that a question names must be the first (#483).
    [Theory]
    [InlineData("What does section 23 of the Consumer Rights Act say?", "CRA 2015 s.23")]
    [InlineData("What does s.23 of the Consumer Rights Act say?", "CRA 2015 s.23")]
    [InlineData("What does s 23 of the Consumer Rights Act say?", "CRA 2015 s.23")]
    [InlineData("What does CRA 23 say?", "CRA 2015 s.23")]
    [InlineData("What does CRA s23 say?", "CRA 2015 s.23")]
    [InlineData("Tell me about CRA 23.", "CRA 2015 s.23")]
    [InlineData("Does CRA 2015 23 cover a used car?", "CRA 2015 s.23")]
    [InlineData("What does s23 of the Consumer Rights Act say?", "CRA 2015 s.23")]
    [InlineData("What does section 19 of the Consumer Rights Act say?", "CRA 2015 s.19")]
    [InlineData("What does section 19(14) of the Consumer Rights Act 2015 say?", "CRA 2015 s.19")]
    [InlineData("What does section 100 of the Consumer Credit Act 1974 say?", "CCA 1974 s.100")]
    [InlineData("I bought a faulty car online. What does section 24 say?", "CRA 2015 s.24")]
    [InlineData("What does regulation 29 of the Consumer Contracts Regulations say?", "CCR 2013 reg.29")]
    public async Task ASectionThatTheQuestionNamesIsFirst(string question, string expected)
    {
        var hits = await CreateSeedStore().SearchAsync(new RagSearchRequest(question, TopK: 2));

        Assert.Equal(expected, hits[0].Chunk.SectionRef);
    }

    // The right to cancel, and what a person owes who ends the finance, are not about a fault. They came first for most of
    // these questions (#626).
    [Theory]
    [InlineData("They sold me a car with a hidden fault")]
    [InlineData("My car broke down three weeks after I bought it")]
    [InlineData("What are my rights if a used car develops a fault after two months?")]
    [InlineData("The gearbox failed four months after I bought the car from a dealer. Who pays?")]
    [InlineData("Who has to prove the fault was there when I bought it?")]
    [InlineData("got the car on pcp and the engine went after 2 months")]
    [InlineData("can i take it back, only had it 9 days and the gearbox has gone")]
    [InlineData("The car was not fit to sell")]
    [InlineData("my car is not on finance and it has a fault, can I reject it?")]
    [InlineData("I didn't buy it online, can I reject a faulty car?")]
    [InlineData("I never bought it over the telephone. What are my rights if it is faulty after 6 months?")]
    public async Task AQuestionAboutAFaultFindsTheRulesOnFaultsFirst(string question)
    {
        var hits = await CreateSeedStore().SearchAsync(new RagSearchRequest(question, TopK: 2));

        Assert.StartsWith("CRA 2015 s.", hits[0].Chunk.SectionRef, StringComparison.Ordinal);
        Assert.DoesNotContain(hits, hit => hit.Chunk.OnlyFor.Count > 0);
    }

    [Theory]
    [InlineData("bought car online 14 day cooling off", "CCR 2013 reg.29")]
    [InlineData("I bought a car over the phone and changed my mind", "CCR 2013 reg.29")]
    [InlineData("Can I cancel a car that I bought online?", "CCR 2013 reg.29")]
    [InlineData("I am not happy, can I cancel the car I bought online?", "CCR 2013 reg.29")]
    [InlineData("bought on-line, can I cancel", "CCR 2013 reg.29")]
    [InlineData("bought over the telephone, can I cancel", "CCR 2013 reg.29")]
    [InlineData("canceled an online car order", "CCR 2013 reg.29")]
    [InlineData("credit-card claim", "CCA 1974 s.75")]
    [InlineData("paid by creditcard, can I claim", "CCA 1974 s.75")]
    [InlineData("Can I end my hire-purchase early?", "CCA 1974 s.99")]
    [InlineData("the 6-month rule for a fault", "CRA 2015 s.19")]
    [InlineData("termination notice", "CCA 1974 s.99")]
    [InlineData("voluntary termination in arrears", "CCA 1974 s.100")]
    [InlineData("50% rule for pcp", "CCA 1974 s.100")]
    [InlineData("the fourteen-day right", "CCR 2013 reg.29")]
    [InlineData("Can I end my PCP early and hand the car back?", "CCA 1974 s.99")]
    [InlineData("How much do I owe on hire purchase if I have paid half?", "CCA 1974 s.100")]
    public async Task ARuleForOneSituationStillAnswersAQuestionAboutIt(string question, string expected)
    {
        var hits = await CreateSeedStore().SearchAsync(new RagSearchRequest(question, TopK: 2));

        Assert.Equal(expected, hits[0].Chunk.SectionRef);
    }

    private static readonly string[] FaultWords = ["faulty", "a fault", "engine failed", "gearbox gone", "broke down", "reject it", "refund for a fault"];

    public static TheoryData<string> WaysToBuyAtADistance =>
    [
        "bought online", "bought on-line", "bought on the internet", "bought over the phone", "bought a used car by phone", "ordered by telephone",
        "paid on the website", "bought through an app", "over the phone I bought a car", "bought unseen", "bought without seeing it", "bought without viewing it",
        "distance sale"
    ];

    // The 14 days end before every other right, so a person who can have them must see them.
    [Theory]
    [MemberData(nameof(WaysToBuyAtADistance))]
    [InlineData("home delivery car")]
    [InlineData("delivered to my home")]
    public async Task EachWayToBuyAtADistanceFindsThe14Days(string way)
    {
        var store = CreateSeedStore();
        foreach (var wish in (string[])["changed my mind", "changed mind", "return", "return it", "cancel", "can I cancel", "want to give it back"])
        {
            var hits = await store.SearchAsync(new RagSearchRequest($"{way} {wish}", TopK: 2));
            Assert.True(hits.Any(hit => hit.Chunk.SectionRef == "CCR 2013 reg.29"), $"{way} {wish}");
        }
    }

    // From the question sets, and words that no passage has.
    private static readonly string[] NamedFaults =
    [
        .. FaultWords, "broke", "broke down", "breakdown", "engine blew up", "problem", "has a problem", "something is wrong", "clutch has gone", "gearbox has failed",
        "engine died", "conked out", "snapped", "leaking", "oil leak", "smoking", "engine knocks", "noise", "engine light came on", "rotten", "worn", "won't start", "seized",
        "electrical fault", "hidden fault"
    ];

    [Theory]
    [MemberData(nameof(WaysToBuyAtADistance))]
    [InlineData("home delivery car")]
    [InlineData("home delivery")]
    [InlineData("delivered to my home")]
    public async Task AFaultInACarBoughtAtADistanceFindsThe30DaysAndThenThe14(string way)
    {
        var store = CreateSeedStore();
        foreach (var fault in NamedFaults)
        {
            var hits = await store.SearchAsync(new RagSearchRequest($"{way} {fault}", TopK: 2));
            Assert.True(hits.Select(hit => hit.Chunk.SectionRef).SequenceEqual(["CRA 2015 s.22", "CCR 2013 reg.29"]), $"{way} {fault}: {string.Join(", ", hits.Select(hit => hit.Chunk.SectionRef))}");
        }

        foreach (var unknown in (string[])["flurbled", "went doolally", "gave up the ghost", "makes me sad", "is a lemon", "sprocket"])
        {
            var hits = await store.SearchAsync(new RagSearchRequest($"{way} {unknown}", TopK: 2));
            Assert.True(hits.Any(hit => hit.Chunk.SectionRef == "CCR 2013 reg.29"), $"{way} {unknown}");
        }
    }

    [Theory]
    [InlineData("no fault")]
    [InlineData("no faults")]
    [InlineData("without fault")]
    [InlineData("without a fault")]
    [InlineData("without any fault")]
    [InlineData("there isn't any fault")]
    [InlineData("not faulty")]
    [InlineData("it isn't faulty")]
    [InlineData("nothing wrong")]
    [InlineData("nothing is wrong")]
    [InlineData("nothing's wrong with it")]
    [InlineData("no defect")]
    public async Task ACarWithNoFaultCanStillHaveThe14Days(string noFault)
    {
        var store = CreateSeedStore();
        foreach (var question in (string[])[$"return car {noFault}", $"{noFault} can i return the car", $"home delivery car {noFault}", $"bought online {noFault}"])
        {
            var hits = await store.SearchAsync(new RagSearchRequest(question, TopK: 2));
            Assert.True(hits.Any(hit => hit.Chunk.SectionRef == "CCR 2013 reg.29"), question);
        }
    }

    [Theory]
    [InlineData("bought online, clutch gone after 5 months")]
    [InlineData("home delivery car, engine failed after 4 months")]
    public async Task AfterMonthsTheRuleOnSixMonthsComesFirst(string question) =>
        Assert.Equal(["CRA 2015 s.19", "CCR 2013 reg.29"], (await CreateSeedStore().SearchAsync(new RagSearchRequest(question, TopK: 2))).Select(hit => hit.Chunk.SectionRef));

    // People phone a dealer about a fault, and see a car online before they visit. Those words say nothing about how they bought it.
    [Theory]
    [InlineData("i phoned the dealer")]
    [InlineData("dealer not answering phone")]
    [InlineData("the dealer said on the telephone")]
    [InlineData("bought it and spoke to the dealer on the phone")]
    [InlineData("the app says")]
    [InlineData("the dealer's website says")]
    [InlineData("saw the car online")]
    [InlineData("the dealership")]
    [InlineData("the buyer")]
    [InlineData("stopping distance")]
    [InlineData("cooling system")]
    [InlineData("delivery")]
    [InlineData("the day after delivery")]
    [InlineData("home delivery")]
    [InlineData("14 days after")]
    [InlineData("no fault found")]
    public async Task AWordOfTheOnlineNoteDoesNotHideTheRulesOnFaults(string words)
    {
        var store = CreateSeedStore();
        foreach (var question in FaultWords.SelectMany(fault => new[] { $"{words} {fault}", $"{fault} {words}" }))
        {
            var hits = await store.SearchAsync(new RagSearchRequest(question, TopK: 2));
            Assert.True(hits.Count == 0 || hits[0].Chunk.SectionRef != "CCR 2013 reg.29", question);
        }
    }

    [Theory]
    [InlineData("i phoned the dealer to reject the car")]
    [InlineData("dealer won't pick up the phone faulty car")]
    [InlineData("home delivery car faulty engine")]
    [InlineData("faulty car on delivery")]
    [InlineData("gearbox gone the day after home delivery")]
    public async Task TheThirtyDaysComeFirstForAFaultyCar(string question) =>
        Assert.Equal("CRA 2015 s.22", (await CreateSeedStore().SearchAsync(new RagSearchRequest(question, TopK: 2)))[0].Chunk.SectionRef);

    [Theory]
    [InlineData("return car no fault", "CCR 2013 reg.29")]
    [InlineData("home delivery car return", "CCR 2013 reg.29")]
    [InlineData("how do i hand back my pcp car", "CCA 1974 s.99")]
    [InlineData("Can I hand my PCP car back early?", "CCA 1974 s.99")]
    public async Task ARuleThatIsNotTheOnlyOneIsStillThere(string question, string expected) =>
        Assert.Contains(await CreateSeedStore().SearchAsync(new RagSearchRequest(question, TopK: 2)), hit => hit.Chunk.SectionRef == expected);

    // A person who knows the law can ask for it by name. Then no passage of it is left out for having no word of its own.
    [Theory]
    [InlineData("consumer contracts regulations", "CCR 2013 reg.29")]
    [InlineData("consumer contract regulations", "CCR 2013 reg.29")]
    [InlineData("consumer credit act", "CCA 1974 s.99")]
    [InlineData("consumer rights act", "CRA 2015 s.22")]
    public async Task TheFullNameOfALawFindsIt(string name, string expected)
    {
        var store = CreateSeedStore();
        var year = expected.Split(' ')[1];
        foreach (var said in new[] { name, name.ToUpperInvariant(), $"{name} {year}" })
        {
            foreach (var question in new[] { $"What are the {said}?", $"what does the {said} say", said, $"tell me about the {said}, please" })
            {
                var hits = await store.SearchAsync(new RagSearchRequest(question, TopK: 5));
                Assert.True(hits.Any(hit => hit.Chunk.SectionRef == expected), $"{question}: {string.Join(", ", hits.Select(hit => hit.Chunk.SectionRef))}");
                Assert.StartsWith(expected[..3], hits[0].Chunk.SectionRef, StringComparison.Ordinal);
            }
        }
    }

    [Theory]
    [InlineData("end my pch early")]
    [InlineData("can I hand my pch car back early")]
    [InlineData("my car is on pch, how much do I owe")]
    public async Task ContractHireIsNoHirePurchase(string question) =>
        Assert.DoesNotContain(await CreateSeedStore().SearchAsync(new RagSearchRequest(question, TopK: 2)), hit => hit.Chunk.SectionRef is "CCA 1974 s.99" or "CCA 1974 s.100");

    [Theory]
    [InlineData("What do CRA 22 and 24 say?")]
    [InlineData("What do CRA s22 and s24 say?")]
    [InlineData("What does the Consumer Rights Act 2015 22, 24 mean?")]
    public async Task TwoSectionsAfterAnActAreTheFirstTwo(string question)
    {
        var hits = await CreateSeedStore().SearchAsync(new RagSearchRequest(question, TopK: 2));

        Assert.Equal(["CRA 2015 s.22", "CRA 2015 s.24"], hits.Select(h => h.Chunk.SectionRef).Order(StringComparer.Ordinal));
    }

    // People write these words in several ways, and each has to find the rule that names the part.
    [Theory]
    [InlineData("rear sub-frame corroded", "MOT 6.1.1")]
    [InlineData("rear sub frame rust mot", "MOT 6.1.1")]
    [InlineData("sub-frame rusted through", "MOT 6.1.1")]
    [InlineData("rusty subframe", "MOT 6.1.1")]
    [InlineData("rusty subframes", "MOT 6.1.1")]
    [InlineData("seatbelt mounting rusted", "MOT Appendix A")]
    [InlineData("The car was written off", "UK-WRITEOFF-CAT")]
    [InlineData("is it a write off?", "UK-WRITEOFF-CAT")]
    [InlineData("crack in my tyre sidewall", "MOT 5.2.3")]
    [InlineData("bulge in the side wall", "MOT 5.2.3")]
    [InlineData("complaint to dealership", "PLAYBOOK-01")]
    [InlineData("dispute with the dealership", "PLAYBOOK-01")]
    [InlineData("is this car a total loss", "UK-WRITEOFF-CAT")]
    [InlineData("insurance total loss", "UK-WRITEOFF-CAT")]
    [InlineData("euro6 dpf", "MOT 8.2.2")]
    [InlineData("euro5 dpf", "MOT 8.2.2")]
    [InlineData("my euro6 exhaust", "MOT 8.2.2")]
    [InlineData("Cat A", "UK-WRITEOFF-CAT")]
    [InlineData("is cat a dangerous", "UK-WRITEOFF-CAT")]
    [InlineData("what does cat a mean", "UK-WRITEOFF-CAT")]
    [InlineData("is cat a repairable", "UK-WRITEOFF-CAT")]
    [InlineData("cat a scrap", "UK-WRITEOFF-CAT")]
    [InlineData("dealer sold me a total loss car", "UK-WRITEOFF-CAT")]
    [InlineData("my car is a total loss who pays", "UK-WRITEOFF-CAT")]
    [InlineData("is a cat a car safe", "UK-WRITEOFF-CAT")]
    public async Task EachSpellingFindsThePassage(string question, string expected)
    {
        var hits = await CreateSeedStore().SearchAsync(new RagSearchRequest(question, TopK: 2));

        Assert.Contains(expected, hits.Select(h => h.Chunk.SectionRef));
        if (question.Contains("frame", StringComparison.Ordinal))
        {
            // The answer has the words for a subframe, whichever way the question writes it.
            Assert.Contains(ShortPart.For(question, hits.Single(h => h.Chunk.SectionRef == expected).Chunk.ShortParts), part => part.Title == "The subframe");
        }
    }

    private static readonly string[] Apart = [" ", "-"];

    // A name is written in many ways, so this makes them: the words with a space, a hyphen and nothing between them, in
    // small and capital letters, with an "s", and in more than one question.
    [Theory]
    [InlineData("UK-CAZ-EURO", "clean air zone|low emission zone|low emissions zone|ultra low emission zone|ulez|lez|caz|congestion charge")]
    [InlineData("UK-WRITEOFF-CAT", "write off|written off|cat n|cat b|cat c|category n")]
    [InlineData("UK-VED-V149", "road tax|expensive car supplement")]
    [InlineData("PLAYBOOK-01", "motor ombudsman|ombudsman|ombudsmen")]
    public async Task EachWayToWriteANameFindsThePassage(string expected, string names)
    {
        var store = CreateSeedStore();
        var missed = new List<string>();
        foreach (var words in names.Split('|').Select(name => name.Split(' ')))
        {
            // "congestioncharge" and "categoryn" are not words that people write.
            foreach (var joined in words.Any(word => word is "charge" or "supplement" or "low" or "category" or "motor") ? Apart : [.. Apart, ""])
            {
                var name = string.Join(joined, words);
                foreach (var question in new[] { name, name.ToUpperInvariant(), $"What is the {name}?", $"tell me about {name}" })
                {
                    if ((await store.SearchAsync(new RagSearchRequest(question, TopK: 2))).All(h => h.Chunk.SectionRef != expected))
                    {
                        missed.Add(question);
                    }
                }
            }
        }

        Assert.Empty(missed);
    }

    // The whole way of a real question: search, then the parts. No part may be lost for a word that we do not know, for
    // a "not", or for a second subject.
    [Theory]
    [InlineData("does my car meet ulez", "UK-CAZ-EURO", "Which zones|Does my car meet the standard|Central London")]
    [InlineData("euro6 diesel", "UK-CAZ-EURO", "Which zones|Does my car meet the standard|Central London")]
    [InlineData("Is there a congestion charge?", "UK-CAZ-EURO", "Which zones|Does my car meet the standard|Central London")]
    [InlineData("is my old petrol exempt from ulez and the congestion charge", "UK-CAZ-EURO", "Which zones|Does my car meet the standard|Central London")]
    [InlineData("is a £45,000 electric car exempt from the extra tax", "UK-VED-V149", "The usual rate|The extra for expensive cars")]
    [InlineData("the garage did extra work without asking", "PLAYBOOK-02", "What a quote should show|What you have to pay")]
    [InlineData("garage did a bad repair, do I have to pay", "PLAYBOOK-02", "What a quote should show|What you have to pay")]
    [InlineData("complain about the dealer", "PLAYBOOK-01", "A dealer or a garage|Finance or a credit card")]
    [InlineData("complain about the dealer, not on finance", "PLAYBOOK-01", "A dealer or a garage|Finance or a credit card")]
    [InlineData("motor ombudsman or the financial ombudsman?", "PLAYBOOK-01", "A dealer or a garage|Finance or a credit card")]
    public async Task ARealQuestionGetsEachPartThatCanApply(string question, string passage, string parts)
    {
        var hits = await CreateSeedStore().SearchAsync(new RagSearchRequest(question, TopK: 2));

        Assert.Equal(parts, string.Join('|', ShortPart.For(question, Assert.Single(hits, h => h.Chunk.SectionRef == passage).Chunk.ShortParts).Select(part => part.Title)));
    }

    [Theory]
    [InlineData("is a cat a big repair")]
    [InlineData("a cat a big repair")]
    [InlineData("is my cat a problem for the seats")]
    [InlineData("my cats scratched the car")]
    public async Task ACatIsNotACategory(string question) =>
        Assert.DoesNotContain(await CreateSeedStore().SearchAsync(new RagSearchRequest(question, TopK: 2)), hit => hit.Chunk.SectionRef == "UK-WRITEOFF-CAT");

    // "any" and "good" say nothing about a subject.
    [Fact]
    public async Task AQuestionOfEverydayWordsFindsNothing() =>
        Assert.Empty(await CreateSeedStore().SearchAsync(new RagSearchRequest("is this any good?", TopK: 2)));

    /// <summary>What a number after an Act can count has no end, so the rule must not need a list of it.</summary>
    [Fact]
    public async Task ANumberThatCountsSomethingAfterAnActNamesNoSection()
    {
        string[] counted = ["hours", "hrs", "hr", "days", "working days", "weeks", "months", "yr old car", "years", "miles", "mile drive", "pounds", "quid", "thousand miles",
            "pence", "percent", "%", "k miles", "previous owners", "faults", "visits to the garage", "cars", "-hour wait", "-day limit", ":00 on Monday"];
        var store = CreateSeedStore();

        foreach (var what in counted)
        {
            var gap = char.IsLetter(what[0]) ? " " : "";
            foreach (var act in new[] { "CRA", "Consumer Rights Act 2015" })
            {
                var question = $"Under the {act} 24{gap}{what}, can I return the car?";
                var hits = await store.SearchAsync(new RagSearchRequest(question, TopK: 1));
                Assert.False(hits is [{ Chunk.SectionRef: "CRA 2015 s.24" }], question);
            }
        }
    }

    [Theory]
    [InlineData("My car failed after 24 days. What does the Consumer Rights Act say?")]
    [InlineData("Under the CRA 24 days have passed, can I return the car?")]
    [InlineData("Under the Consumer Rights Act 2015 24-day old faults count?")]
    [InlineData("Is my Galaxy S24 covered by the Consumer Rights Act?")]
    public async Task ANumberThatIsNoSectionDoesNotPutThatSectionFirst(string question)
    {
        var hits = await CreateSeedStore().SearchAsync(new RagSearchRequest(question, TopK: 2));

        Assert.NotEqual("CRA 2015 s.24", hits[0].Chunk.SectionRef);
    }

    [Theory]
    [InlineData("Failed after 24 days")]
    [InlineData("What does s23 say?")]
    public async Task ANumberAloneNamesNoSection(string question) =>
        Assert.DoesNotContain(
            await CreateSeedStore().SearchAsync(new RagSearchRequest(question, TopK: 2)),
            h => h.Chunk.SectionRef is "CRA 2015 s.23" or "CRA 2015 s.24");

    // Section 19 has a passage of its own, because a longer passage for section 23 hid both from these questions (#483).
    [Theory]
    [InlineData("Is the dealer liable for a fault after five months?")]
    [InlineData("What are my rights if a used car develops a fault after two months?")]
    public async Task AFaultInTheFirstMonths_FindsTheLawForIt(string question)
    {
        var hits = await CreateSeedStore().SearchAsync(new RagSearchRequest(question, TopK: 2));

        Assert.Contains(hits, h => h.Chunk.SectionRef is "CRA 2015 s.19" or "CRA 2015 s.23");
    }

    [Theory]
    [InlineData("The car broke down ten days after I bought it. Can I get my money back?")]
    [InlineData("Can I return a faulty car within 30 days?")]
    [InlineData("I bought a faulty car last week and want a full refund")]
    public async Task AFaultyCarInTheFirstThirtyDays_FindsTheRightToReturnItFirst(string question)
    {
        var hits = await CreateSeedStore().SearchAsync(new RagSearchRequest(question, TopK: 2));

        Assert.Equal("CRA 2015 s.22", hits[0].Chunk.SectionRef);
    }

    private static CraEligibilityReport CheckDealerSale(DateOnly received, DateOnly today) =>
        JevVerifiers.VerifyCraEligibility(received, received, SellerType.Dealer, PaymentMethod.Cash, today);

    [Fact]
    public async Task Section611LeavesPrescribedAreasToAppendixA()
    {
        var store = CreateSeedStore();

        var general = Assert.Single(await store.SearchAsync(new RagSearchRequest("chassis 6.1.1", TopK: 1))).Chunk;
        var prescribed = Assert.Single(await store.SearchAsync(new RagSearchRequest("MOT Appendix A", TopK: 1))).Chunk;

        Assert.Equal("MOT 6.1.1", general.SectionRef);
        Assert.Contains("but not prescribed areas", general.Content, StringComparison.Ordinal);
        Assert.DoesNotContain("30 cm", general.Content, StringComparison.Ordinal);
        Assert.Equal("MOT Appendix A", prescribed.SectionRef);
        Assert.Contains("within 30 cm of the mounting", prescribed.Content, StringComparison.Ordinal);
        Assert.Contains("braking system actuation component mounting", prescribed.Content, StringComparison.Ordinal);
        Assert.Contains("functionality of the braking system is affected", prescribed.Content, StringComparison.Ordinal);
        Assert.Contains("control of the vehicle is likely to be adversely affected", prescribed.Content, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData("my car no longer works")]
    [InlineData("finger and thumb pain")]
    [InlineData("how strong is a metal hole punch")]
    public async Task EverydayWordsDoNotBringUpCorrosionFirst(string query)
    {
        var hits = await CreateSeedStore().SearchAsync(new RagSearchRequest(query, TopK: 3));

        // A car that has stopped working is a question about the buyer's rights, if about anything.
        Assert.DoesNotContain(
            hits.TakeWhile(h => h.Chunk.SectionRef != "CRA 2015 s.22"),
            h => h.Chunk.SectionRef is "MOT 6.1.1" or "MOT Appendix A");
    }

    [Fact]
    public void EveryPassageNamesItsSourceAndAnApprovedLicence()
    {
        // Decision 0004 allows only OGL sources and our own playbooks. Which passage a question
        // should find is scored in Kerbscope.Evals.
        var passages = Directory
            .GetFiles(Path.Combine(AppContext.BaseDirectory, "data", "rag-seed"), "*.md", SearchOption.AllDirectories)
            .SelectMany(file => MarkdownRagChunker.ParseDocument(File.ReadAllText(file)))
            .ToList();

        Assert.NotEmpty(passages);
        Assert.All(passages, passage =>
        {
            var ours = passage.SectionRef.StartsWith("PLAYBOOK-", StringComparison.Ordinal);
            Assert.Equal(ours ? "kerbscope-curated" : "OGL-3.0", passage.Licence);
            Assert.False(string.IsNullOrWhiteSpace(passage.CanonicalUrl));
        });
    }

    [Fact]
    public async Task AResultCarriesItsPassagesSourceAndLicence()
    {
        var hits = await CreateSeedStore().SearchAsync(new RagSearchRequest("Section 99 voluntary termination 50%", TopK: 2));

        var hit = Assert.Single(hits, h => h.Chunk.SectionRef == "CCA 1974 s.99");
        Assert.Equal(hit.Chunk.Licence, hit.Citation.Licence);
        Assert.Equal(hit.Chunk.CanonicalUrl, hit.Citation.CanonicalUrl);
    }

    [Theory]
    [InlineData("best pizza restaurant in Leeds")]
    [InlineData("how to bake sourdough bread at home")]
    [InlineData("Premier League football scores tonight")]
    [InlineData("weather forecast in London today")]
    [InlineData("best coffee shops in the UK")]
    [InlineData("what is the capital of France")]
    [InlineData("recipe for spicy chicken curry")]
    [InlineData("train times from Leeds to Manchester")]
    [InlineData("who won the 2015 election")]
    [InlineData("24 hour pharmacy")]
    [InlineData("best movies of 1974")]
    [InlineData("9 to 5 jobs")]
    [InlineData("I have 75 cats")]
    [InlineData("the 2015 election")]
    [InlineData("what happened in 1974")]
    [InlineData("the year 2013 in review")]
    [InlineData("24 hours in Paris")]
    [InlineData("99 red balloons lyrics")]
    [InlineData("my 9 year old loves dinosaurs")]
    [InlineData("flights under 50 pounds")]
    [InlineData("chapter 22 of my novel")]
    [InlineData("what is new in version 5.2.3")]
    [InlineData("it's 24 hours until the party")]
    [InlineData("what's 9 times 9")]
    [InlineData("bus 56 to town")]
    [InlineData("the 100 metres world record")]
    [InlineData("29 February birthday ideas")]
    [InlineData("30 minute pasta recipe")]
    [InlineData("section 1974 of the stadium")]
    [InlineData("how fast is a Model S 100")]
    [InlineData("Galaxy S 24 phone price")]
    [InlineData("Galaxy S24 price")]
    [InlineData("section 24hr")]
    [InlineData("s 24hr gym")]
    [InlineData("section 75th street")]
    [InlineData("section 75A")]
    [InlineData("is a reg 24 car worth buying")]
    [InlineData("What does reg 24 mean?")]
    [InlineData("bought a reg 22 car")]
    public async Task OffTopicEvaluationSet_ReturnsNoCitations(string offTopicQuery)
    {
        var store = CreateSeedStore();

        var hits = await store.SearchAsync(new RagSearchRequest(offTopicQuery, TopK: 3));

        Assert.Empty(hits);
    }

    [Theory]
    [InlineData(" ")]
    [InlineData("1")]
    [InlineData("1,")]
    [InlineData("section ")]
    public async Task AVeryLongQuestionIsSearchedQuickly(string repeated)
    {
        var query = "section" + string.Concat(Enumerable.Repeat(repeated, 64_000 / repeated.Length)) + "x";
        var store = CreateSeedStore();
        await store.SearchAsync(new RagSearchRequest("warm up", TopK: 3));

        var timer = System.Diagnostics.Stopwatch.StartNew();
        await store.SearchAsync(new RagSearchRequest(query, TopK: 3));

        // Normally well under 100 ms. The slow pattern took over 5 seconds.
        Assert.True(timer.Elapsed < TimeSpan.FromSeconds(2), $"Took {timer.Elapsed}.");
    }

    [Fact]
    public async Task ATeslaModelNameIsNotASection()
    {
        var hits = await CreateSeedStore().SearchAsync(new RagSearchRequest("Is a Tesla Model S 75 ULEZ compliant?", TopK: 3));

        Assert.DoesNotContain(hits, h => h.Chunk.SectionRef == "CCA 1974 s.75");
    }

    [Theory]
    [InlineData("What does section 24 say?", "CRA 2015 s.24")]
    [InlineData("s.75 claim", "CCA 1974 s.75")]
    [InlineData("s 75 claim", "CCA 1974 s.75")]
    [InlineData("MOT 5.2.3", "MOT 5.2.3")]
    [InlineData("Section 99 voluntary termination", "CCA 1974 s.99")]
    [InlineData("sections 22 and 24", "CRA 2015 s.22")]
    [InlineData("sections 22 and 24", "CRA 2015 s.24")]
    [InlineData("reg 29 cooling off", "CCR 2013 reg.29")]
    [InlineData("what is regulation 29?", "CCR 2013 reg.29")]
    [InlineData("CRA 24", "CRA 2015 s.24")]
    [InlineData("What does section 19 say?", "CRA 2015 s.19")]
    [InlineData("What does section 23 say?", "CRA 2015 s.23")]
    [InlineData("what does CCA 99 say", "CCA 1974 s.99")]
    [InlineData("CCR 29", "CCR 2013 reg.29")]
    [InlineData("explain 9 of the Consumer Rights Act", "CRA 2015 s.9")]
    [InlineData("brake defect 1.1.14", "MOT 1.1.14")]
    [InlineData("tyre 5.2.3", "MOT 5.2.3")]
    [InlineData("chassis 6.1.1", "MOT 6.1.1")]
    [InlineData("corroded subframe", "MOT 6.1.1")]
    [InlineData("MOT item 8.2.2", "MOT 8.2.2")]
    [InlineData("What does the CRA 2015 say?", "CRA 2015 s.22")]
    [InlineData("How does CRA 2015 protect me?", "CRA 2015 s.9")]
    [InlineData("What is the CCA 1974?", "CCA 1974 s.75")]
    [InlineData("What is the CCR 2013?", "CCR 2013 reg.29")]
    [InlineData("how do I use sec 75", "CCA 1974 s.75")]
    [InlineData("sect 75", "CCA 1974 s.75")]
    [InlineData("§75", "CCA 1974 s.75")]
    [InlineData("Section-75", "CCA 1974 s.75")]
    [InlineData("section (75)", "CCA 1974 s.75")]
    [InlineData("Section: 75", "CCA 1974 s.75")]
    [InlineData("section number 75", "CCA 1974 s.75")]
    [InlineData("make a section no. 75 claim", "CCA 1974 s.75")]
    [InlineData("can I make a s75 claim", "CCA 1974 s.75")]
    [InlineData("Does section no. 99 let me hand the car back", "CCA 1974 s.99")]
    [InlineData("ss 22 and 24", "CRA 2015 s.24")]
    [InlineData("sections 22-24", "CRA 2015 s.24")]
    [InlineData("s.22-24", "CRA 2015 s.24")]
    [InlineData("my car failed on 5.2.3", "MOT 5.2.3")]
    [InlineData("What does 5.2.3 mean on my certificate?", "MOT 5.2.3")]
    [InlineData("advisory notice 6.1.1", "MOT 6.1.1")]
    [InlineData("Rear suspension corroded 6.1.1", "MOT 6.1.1")]
    [InlineData("emissions test 8.2.2", "MOT 8.2.2")]
    [InlineData("smoke 8.2.2", "MOT 8.2.2")]
    [InlineData("wheel cord showing 5.2.3", "MOT 5.2.3")]
    public async Task NumberUsedAsASectionReference_FindsThatSection(string query, string expectedSectionRef)
    {
        var store = CreateSeedStore();

        var hits = await store.SearchAsync(new RagSearchRequest(query, TopK: 3));

        Assert.Contains(hits, h => h.Chunk.SectionRef == expectedSectionRef);
    }

    /// <summary>
    /// We hold no section with this number in the law that the question names, so another law's section must not take its
    /// place (#597). "CCA 22" has no other words, so it finds nothing.
    /// </summary>
    [Theory]
    [InlineData("What does section 9 of the Consumer Credit Act say?", "CCA")]
    [InlineData("What does section 9 of the Consumer Credit Act say, and is it like the Consumer Rights Act?", "CCA|CRA 2015 s.22")]
    [InlineData("What does section 75 of the Consumer Rights Act say?", "CRA")]
    [InlineData("CCA 22", null)]
    [InlineData("s.99 CRA 2015", "CRA")]
    public async Task ASectionOfAnotherLaw_DoesNotComeFirst(string query, string? first)
    {
        var hits = await CreateSeedStore().SearchAsync(new RagSearchRequest(query, TopK: 2));

        if (first is null)
        {
            Assert.Empty(hits);
        }
        else
        {
            Assert.Contains(first.Split('|'), law => hits[0].Chunk.SectionRef.StartsWith(law, StringComparison.Ordinal));
        }
    }

    /// <summary>The chat shows two results. Naming a law beside another law's section must not push the section out.</summary>
    [Theory]
    [InlineData("What is the difference between section 75 and the Consumer Rights Act?", "CCA 1974 s.75")]
    [InlineData("Dealer went bust, can I use section 75 instead of the Consumer Rights Act 2015?", "CCA 1974 s.75")]
    [InlineData("The Consumer Rights Act says 30 days but the finance company says section 99 applies", "CCA 1974 s.99")]
    [InlineData("Is it section 22 or the consumer credit act for a faulty car on finance?", "CRA 2015 s.22")]
    public async Task ASectionBesideAnotherLaw_ComesFirst(string query, string expected)
    {
        var hits = await CreateSeedStore().SearchAsync(new RagSearchRequest(query, TopK: 2));

        Assert.Equal(expected, hits[0].Chunk.SectionRef);
    }

    /// <summary>Many people give the wrong law for section 75. Their other words still find it.</summary>
    [Fact]
    public async Task ASectionOfAnotherLaw_IsStillFoundByItsSubject()
    {
        var hits = await CreateSeedStore().SearchAsync(
            new RagSearchRequest("does section 75 of the consumer rights act cover my credit card deposit", TopK: 1));

        Assert.Equal("CCA 1974 s.75", hits[0].Chunk.SectionRef);
    }

    [Fact]
    public async Task TwoLawsAndTheirSections_AreBothFound()
    {
        var hits = await CreateSeedStore().SearchAsync(
            new RagSearchRequest("section 75 of the Consumer Credit Act and section 22 of the Consumer Rights Act", TopK: 2));

        Assert.Equal(["CCA 1974 s.75", "CRA 2015 s.22"], hits.Select(h => h.Chunk.SectionRef).Order(StringComparer.Ordinal));
    }

    [Theory]
    [InlineData("Vehicle Excise Duty Expensive Car Supplement electric £50,000", "UK-VED-V149", "https://www.gov.uk/vehicle-tax-rate-tables")]
    [InlineData("Category S structural insurance write-off", "UK-WRITEOFF-CAT", "https://www.gov.uk/scrapped-and-written-off-vehicles/insurance-writeoffs")]
    [InlineData("Clean Air Zone ULEZ Euro 6 diesel", "UK-CAZ-EURO", "https://www.gov.uk/guidance/driving-in-a-clean-air-zone")]
    public async Task UkRulesTopics_CarryDedicatedOfficialCanonicalUrls(
        string query,
        string expectedSectionRef,
        string expectedCanonicalUrl)
    {
        var store = CreateSeedStore();

        var hits = await store.SearchAsync(new RagSearchRequest(query, RagCollection.UkRules, TopK: 1));

        Assert.Single(hits);
        Assert.Equal(expectedSectionRef, hits[0].Chunk.SectionRef);
        Assert.Equal(expectedCanonicalUrl, hits[0].Citation.CanonicalUrl);
    }
}
