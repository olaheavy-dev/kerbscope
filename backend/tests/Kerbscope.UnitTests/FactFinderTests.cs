using System.Runtime.CompilerServices;
using System.Text.Json;
using System.Text.RegularExpressions;
using Kerbscope.Agents.Finding;
using Kerbscope.Agents.Harness;
using Kerbscope.Agents.Orchestrators;
using Kerbscope.Agents.SpecialistAgents;
using Kerbscope.Core.Models;
using Kerbscope.Infrastructure.GovUk;
using Kerbscope.Infrastructure.Providers;
using Kerbscope.Infrastructure.Rag;
using Kerbscope.MCP;
using Microsoft.Extensions.AI;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace Kerbscope.UnitTests;

/// <summary>
/// One AI chooses among everything that we have (#674). Its replies are made up here, so these tests say what our code does
/// with a choice, and not how good the choice is.
/// </summary>
public sealed class FactFinderTests
{
    private const string Lump = "There is a lump in my tyre from a pothole";
    private const string Tyres = "MOT 5.2.3";

    [Fact]
    public async Task AFollowUp_ShowsTheChosenGuide_WithEveryPart()
    {
        var chat = new Chat(sent => Reply([IdOf(sent, Tyres)], about: 1));

        var result = await chat.AskAsync("would it fail on that", [Lump]);

        Assert.Equal(AgentRunStatuses.Completed, result.Status);
        Assert.Equal(["source.1"], result.FactIds);
        var guide = Assert.Single(result.Guides);
        Assert.Equal(Tyres, guide.Citation.SectionRef);
        Assert.Equal((await chat.Data.SearchAllForAPersonAsync([Lump], 20, CancellationToken.None))[0].Hits.Single(g => g.SectionRef == Tyres).ShortWords, guide.Words);
        Assert.Equal([Tyres], result.Citations.Select(c => c.SectionRef));
        Assert.Contains(result.ToolReceipts, receipt => receipt is { ToolName: "search_uk_knowledge", Succeeded: true });
    }

    [Theory]
    [InlineData("answered", false)]
    [InlineData("related", true)]
    public async Task ACodeOfAnEarlierQuestion_ComesFirst_AndSaysWhenItIsNoAnswer(string outcome, bool saysNoAnswer)
    {
        var result = await new Chat(_ => Reply(["code.P0420"], 1, outcome)).AskAsync("is that safe to drive", ["what is P0420"]);

        Assert.Equal(AgentRunStatuses.Completed, result.Status);
        Assert.Equal(("P0420", true, saysNoAnswer), (result.Earlier!.Names, result.Earlier.ComesFirst, result.Earlier.SaysNoAnswer));
        Assert.Contains(EarlierFact.Label, result.Summary, StringComparison.Ordinal);
    }

    [Fact]
    public async Task ThePersonLeaves_AndNothingAnswersInItsPlace()
    {
        using var person = new CancellationTokenSource();
        var chat = new Chat(_ =>
        {
            person.Cancel();
            throw new OperationCanceledException(person.Token);
        });

        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => chat.AskAsync(new AgentRunRequest("is a lump a fail"), person.Token));

        Assert.DoesNotContain(chat.Log, line => line.Contains("today's path answers", StringComparison.Ordinal));
    }

    [Theory]
    [InlineData("code.P0420", "code.P0300")]
    // The AI is told to choose the fewest facts, so it may leave one out.
    [InlineData("code.P0420")]
    public async Task OfTwoEarlierCodes_TheSecondIsNamedAsNotChecked(params string[] chosen)
    {
        var result = await new Chat(_ => Reply(chosen, 1)).AskAsync("are they bad", ["what are P0420 and P0300"]);

        Assert.Equal("P0420", result.Earlier!.Names);
        Assert.Contains("Fault code P0300 was not checked.", result.Summary, StringComparison.Ordinal);
    }

    /// <summary>
    /// The page shows an earlier fact that comes first, and then only the card of an open car (ChatCards.tsx). So nothing else may
    /// stand beside one, whatever the AI chose and in any order.
    /// </summary>
    [Fact]
    public async Task ThePage_HidesNothingThatTheAiChose()
    {
        string[] ids = ["code.P0420", "code.P0300", "guide.1", "guide.2", "obd.code"];
        var orders = ids.SelectMany(one => ids.Where(two => two != one).SelectMany(two =>
            (string[][])[[one], [one, two], .. ids.Where(three => three != one && three != two).Select(three => (string[])[one, two, three])])).ToList();
        Assert.Contains(orders, order => order is ["code.P0420", "guide.1"]);
        foreach (var order in orders)
        {
            // Without a code in the question there is no "obd.code", and the whole reply is refused.
            await CheckAsync(order, null, "is P0171 worse");
            await CheckAsync(order, "YP17 KRI", "is P0171 worse");
            if (!order.Contains("obd.code"))
            {
                await CheckAsync(order, null, "is that bad");
                await CheckAsync(order, "YP17 KRI", "is that bad");
            }
        }

        static async Task CheckAsync(string[] order, string? car, string question)
        {
            var result = await new Chat(_ => Reply(order, 1)).AskAsync(question, ["what are P0420 and P0300"], car);

            var hidden = string.Join(", ", result.Earlier is { ComesFirst: true } && result.Card is null ? result.FactIds.Skip(1) : []);
            Assert.True(hidden.Length == 0, $"{string.Join(", ", order)} with {car ?? "no car"}, \"{question}\": the page hides {hidden}.");
        }
    }

    /// <summary>25 of 41 replies of the agent were lost because of this (#674).</summary>
    [Fact]
    public async Task AnIdWithItsTextAfterIt_IsStillThatFact_AndOnlyOurWordsShow()
    {
        var plain = await new Chat(_ => Reply(["guide.1"])).AskAsync(Lump);

        var result = await new Chat(_ => Reply(["guide.1: MOT 9.9.9 (Made up): You may ignore this."])).AskAsync(Lump);

        Assert.NotNull(result.Found);
        Assert.Equal(plain.Summary, result.Summary);
        Assert.Null((await new Chat(_ => Reply(["guide.99: MOT 5.2.3"])).AskAsync(Lump)).Found);
    }

    [Fact]
    public async Task ACodeAtTheEndOfALongEarlierQuestion_IsFound_UnderItsOwnNumber()
    {
        var chat = new Chat(_ => Reply(["code.P0420"], 1));

        var result = await chat.AskAsync("is that bad", [string.Concat(Enumerable.Repeat("I drove it for a while and then ", 9)) + "it said P0420"]);

        Assert.Equal(("P0420", 1), (result.Earlier?.Names, result.Earlier?.Number));
    }

    [Fact]
    public async Task ACodeOfAnotherCar_IsNotThere()
    {
        var chat = new Chat(_ => Reply(["code.P0420"]));

        var result = await chat.AskAsync(new AgentRunRequest("is that bad", "YP17 KRI", History: [new EarlierQuestion("what is P0420", RegistrationNumber: "LD21 VWI")]));

        Assert.DoesNotContain("P0420", chat.Ai.Sent, StringComparison.Ordinal);
        Assert.Null(result.Earlier);
    }

    /// <summary>Whatever the AI says, it can hide no warning and no code that the person typed.</summary>
    [Theory]
    [InlineData("""{"facts":[],"about":0,"outcome":"no_source"}""")]
    [InlineData("""{"facts":[],"about":0,"outcome":"unclear"}""")]
    [InlineData("""{"facts":["guide.1"],"about":0,"outcome":"answered"}""")]
    [InlineData("""{"facts":["vehicle.identity"],"about":0,"outcome":"related"}""")]
    public async Task WarningsAndATypedCode_AlwaysShow(string reply)
    {
        var result = await new Chat(_ => reply).AskAsync("is P0420 bad", car: "MK15 CLI");

        Assert.Subset(result.FactIds.ToHashSet(), new HashSet<string> { AnswerFacts.ObdCode, AnswerFacts.VehicleMileage, AnswerFacts.MotDefects });
    }

    [Fact]
    public async Task BuyerRightsLaw_NeverReachesTheAi_UntilADealerIsNamed()
    {
        const string searches = """{"searches":["the right to reject a car under the Consumer Rights Act","a lump in the tyre from a pothole"]}""";
        var (cars, dealer) = (new Chat(_ => "{}", searches: searches), new Chat(_ => "{}", searches: searches) { Specialist = KerbscopeAgentCatalog.ConsumerRightsSpecialistId });

        await cars.AskAsync("the clutch went");
        await dealer.AskAsync(new AgentRunRequest("the clutch went", CraInput:
            new CraCheckInput(new DateOnly(2026, 12, 1), new DateOnly(2026, 12, 15), SellerType.Dealer, PaymentMethod.PcpFinance)));

        Assert.DoesNotMatch(@"(?m)^guide\.\d+: (CRA|CCA|CCR|PLAYBOOK-01)", cars.Ai.Sent);
        Assert.Matches(@"(?m)^guide\.\d+: CRA ", dealer.Ai.Sent);
    }

    [Theory]
    [InlineData("can I give it back to the dealer and get a refund", "purchase date")]
    [InlineData("how do I paint a fence", "No matching source")]
    public async Task WithNoSource_TodaysReplyStandsIn(string question, string says)
    {
        var result = await new Chat(_ => Reply([], outcome: "no_source")).AskAsync(question);

        Assert.Equal(AgentRunStatuses.EvidenceUnavailable, result.Status);
        Assert.Contains(says, result.Summary, StringComparison.Ordinal);
    }

    [Fact]
    public async Task OfManyGuides_TheFirstTwoShow()
    {
        string[] chosen = [];
        var chat = new Chat(sent =>
        {
            chosen = [.. Regex.Matches(sent, @"(?m)^(guide\.\d+): (MOT \d\S+) ").Select(m => m.Groups[2].Value).Take(3).Reverse()];
            return Reply([.. chosen.Select(section => IdOf(sent, section))]);
        });

        var result = await chat.AskAsync("what fails an MOT");

        Assert.Equal(3, chosen.Length);
        Assert.Equal(chosen[..2], result.Guides.Select(guide => guide.Citation.SectionRef));
    }

    /// <summary>The same answer as with the trial switched off, lookups included.</summary>
    [Theory]
    [InlineData("")]
    [InlineData("no JSON")]
    [InlineData("[]")]
    [InlineData("{}")]
    [InlineData("""{"facts":"guide.1","about":0,"outcome":"answered"}""")]
    [InlineData("""{"facts":[1],"about":0,"outcome":"answered"}""")]
    [InlineData("""{"facts":["guide.99"],"about":0,"outcome":"answered"}""")]
    [InlineData("""{"facts":["guide.1","CRA s.20"],"about":0,"outcome":"answered"}""")]
    [InlineData("""{"facts":["guide.1"],"about":2,"outcome":"answered"}""")]
    [InlineData("""{"facts":["guide.1"],"about":-1,"outcome":"answered"}""")]
    [InlineData("""{"facts":["guide.1"],"about":1.5,"outcome":"answered"}""")]
    [InlineData("""{"facts":["guide.1"],"about":0,"outcome":"sure"}""")]
    [InlineData("""{"facts":["guide.1"],"about":0,"outcome":"no_source"}""")]
    [InlineData("""{"facts":["guide.1"],"about":0,"outcome":"unclear"}""")]
    [InlineData("""{"facts":[],"about":0,"outcome":"answered"}""")]
    [InlineData("""{"facts":[],"about":0,"outcome":"related"}""")]
    [InlineData("""{"facts":["\ud800"],"about":0,"outcome":"answered"}""")]
    [InlineData("THROWS")]
    [InlineData("SLOW")]
    public async Task APlainFault_StillShowsTodaysAnswer(string reply)
    {
        var (trial, today) = (new Chat(_ => reply, isSlow: reply == "SLOW"), new Chat(null));

        var result = await trial.AskAsync("would it fail on that", [Lump], "LD21 VWI");
        var expected = await today.AskAsync("would it fail on that", [Lump], "LD21 VWI");

        Assert.NotEmpty(trial.Ai.Sent);
        Assert.Equal(Comparable(expected), Comparable(result));
    }

    [Fact]
    public async Task EachLookup_NeedsItsOwnPermission()
    {
        var (noGuides, noCodes) = (
            new Chat(_ => "{}", new McpOptions { AllowedTools = ["lookup_obd_code"] }),
            new Chat(_ => "{}", new McpOptions { AllowedTools = ["search_uk_knowledge"] }, searches: """{"searches":["a lump in the tyre from a pothole"]}"""));

        await noGuides.AskAsync("is that bad", ["what is P0420"]);
        await noCodes.AskAsync("is that bad", ["what is P0420"]);

        Assert.Empty(noGuides.Ai.Sent);
        Assert.Contains("guide.1: ", noCodes.Ai.Sent, StringComparison.Ordinal);
        Assert.DoesNotContain("code.P0420", noCodes.Ai.Sent, StringComparison.Ordinal);
    }

    [Fact]
    public async Task ARecallQuestion_KeepsItsOwnPath()
    {
        var chat = new Chat(_ => "{}");

        await chat.AskAsync(new AgentRunRequest("any recalls", "YP17 KRI", RecallQuestion: true));

        Assert.Empty(chat.Ai.Sent);
    }

    [Theory]
    [InlineData("nonsense YP17 KRI")]
    [InlineData("""{"facts":["YP17 KRI"],"about":0,"outcome":"answered"}""")]
    public async Task NoPlate_ReachesTheAiOrTheLog(string reply)
    {
        var chat = new Chat(_ => reply);

        await chat.AskAsync("does YP17KRI fail on that", ["my yp17 kri has a lump"], "YP17 KRI");

        Assert.Contains("[registration]", chat.Ai.Sent, StringComparison.Ordinal);
        Assert.DoesNotMatch("(?i)yp17 ?kri", chat.Ai.Sent);
        Assert.NotEmpty(chat.Log);
        Assert.All(chat.Log, line => Assert.DoesNotMatch("(?i)yp17 ?kri", line));
    }

    [Theory]
    [InlineData(null, ChooseFactsWith.Steps)]
    [InlineData("", ChooseFactsWith.Steps)]
    [InlineData("steps", ChooseFactsWith.Steps)]
    [InlineData("FoundGuides", ChooseFactsWith.FoundGuides)]
    public void TheSwitch_IsOffUnlessItIsSet(string? value, ChooseFactsWith way) => Assert.Equal(way, With(value).ChooseWith);

    [Theory]
    [InlineData("All")]
    [InlineData("77")]
    public void AWayThatDoesNotExist_StopsTheStart(string value) => Assert.Throws<InvalidOperationException>(() => With(value));

    [Theory]
    [InlineData(KerbscopeAgentCatalog.MechanicQuoteAuditorId, "needs its line items")]
    [InlineData(KerbscopeAgentCatalog.ConsumerRightsSpecialistId, "needs the purchase date")]
    public async Task APriceOrARight_IsLookedUpFirst_AndThenThePersonIsAskedForTheDetails(string specialist, string asks)
    {
        var found = await new Chat(sent => Reply([IdOf(sent, Tyres)])) { Specialist = specialist }.AskAsync(new AgentRunRequest(Lump));
        var notFound = await new Chat(_ => Reply([], outcome: "no_source")) { Specialist = specialist }.AskAsync(new AgentRunRequest(Lump));
        var broken = await new Chat(_ => "sorry") { Specialist = specialist }.AskAsync(new AgentRunRequest(Lump));
        var today = await new Chat(null) { Specialist = specialist }.AskAsync(new AgentRunRequest(Lump));

        Assert.Equal(Tyres, Assert.Single(found.Guides).Citation.SectionRef);
        // The AI gets no buyer rights law, so a guide never answers a right.
        Assert.Equal(specialist == KerbscopeAgentCatalog.ConsumerRightsSpecialistId, found.Summary.Contains(asks, StringComparison.Ordinal));
        Assert.All([notFound, broken, today], result => Assert.Contains(asks, result.Summary, StringComparison.Ordinal));
        Assert.Empty(notFound.Guides);
    }

    [Theory]
    [InlineData(KerbscopeAgentCatalog.MechanicQuoteAuditorId, "needs its line items")]
    [InlineData(KerbscopeAgentCatalog.ConsumerRightsSpecialistId, "needs the purchase date")]
    public async Task AGuideThatIsOnlyRelated_ShowsWithTheRequestForDetails(string specialist, string asks)
    {
        var result = await new Chat(sent => Reply([IdOf(sent, Tyres)], outcome: "related")) { Specialist = specialist }
            .AskAsync("The dealer sold me a car with a lump in the tyre, can I get my money back?");

        Assert.Equal(Tyres, Assert.Single(result.Guides).Citation.SectionRef);
        Assert.Contains(asks, result.Summary, StringComparison.Ordinal);
        // The page shows the words that stand before the first guide.
        Assert.True(result.Summary.IndexOf(asks, StringComparison.Ordinal) < result.Summary.IndexOf(Tyres, StringComparison.Ordinal));
    }

    [Fact]
    public async Task AFaultCodeInAQuestionAboutAPrice_IsExplained()
    {
        var result = await new Chat(_ => Reply(["obd.code"])) { Specialist = KerbscopeAgentCatalog.MechanicQuoteAuditorId }.AskAsync("garage wants 500 for P0420, what is it");

        Assert.Contains("obd.code", result.FactIds);
        Assert.Contains("P0420", result.Summary, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData("""{"searches":["Does a tyre with a lump fail the MOT?"]}""")]
    [InlineData("""{"searches":"a lump"}""")]
    [InlineData("""{"searches":[null,""]}""")]
    [InlineData("sorry")]
    [InlineData("THROWS")]
    [InlineData("SLOW")]
    public async Task WhateverTheSearchWriterSays_ThePersonGetsTheGuide_AndNoPlateIsSent(string searches)
    {
        var chat = new Chat(sent => Reply([IdOf(sent, Tyres)]), searches: searches);

        var result = await chat.AskAsync("LD21 VWI has a lump in the tyre", ["is ld21vwi any good"], "LD21 VWI");

        Assert.Equal(Tyres, Assert.Single(result.Guides).Citation.SectionRef);
        Assert.Contains("lump", chat.Ai.SentToTheWriter, StringComparison.Ordinal);
        Assert.All([chat.Ai.SentToTheWriter, chat.Ai.Sent, .. chat.Log], text => Assert.DoesNotContain("VWI", text, StringComparison.OrdinalIgnoreCase));
    }

    [Fact]
    public async Task ThePersonLeaves_WhileTheSearchesAreWritten_AndNothingIsChosen()
    {
        using var person = new CancellationTokenSource(50);
        var chat = new Chat(_ => Reply([]), searches: "SLOW");

        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => chat.AskAsync(new AgentRunRequest(Lump), person.Token));

        Assert.Empty(chat.Ai.Sent);
    }

    /// <summary>A danger was lost because the first step did not know who should answer (#674).</summary>
    [Theory]
    [InlineData("unclear")]
    [InlineData("nobody we know")]
    public async Task WhenTheFirstStepIsUnsure_OurGuidesAreLookedAt_BeforeThePersonIsAsked(string firstStep)
    {
        var found = await new Chat(sent => Reply([IdOf(sent, Tyres)], about: 1)) { Specialist = firstStep }.AskAsync("so is that ok", [Lump]);
        var today = await new Chat(null) { Specialist = firstStep }.AskAsync("so is that ok", [Lump]);

        Assert.Equal(AgentRunStatuses.Completed, found.Status);
        Assert.Equal(Tyres, Assert.Single(found.Guides).Citation.SectionRef);
        Assert.DoesNotContain(KerbscopeMultiAgentOrchestrator.TopicQuestion, found.Summary, StringComparison.Ordinal);
        Assert.Equal(AgentRunStatuses.TopicNeeded, today.Status);
        foreach (var reply in (string[])[Reply([], outcome: "no_source"), Reply([], outcome: "unclear"), "sorry", "THROWS"])
        {
            var asked = await new Chat(_ => reply) { Specialist = firstStep }.AskAsync("so is that ok", [Lump]);
            Assert.Equal((today.Status, today.Summary), (asked.Status, asked.Summary));
        }
    }

    /// <summary>The first step called a question about a car off topic, because what it is about stood in an earlier one (#715).</summary>
    [Theory]
    [InlineData(null)]
    [InlineData("YP17 KRI")]
    [InlineData("ZZ99 ZIZ")]
    public async Task AFollowUpCalledOffTopic_IsLookedUp_BeforeWeSayThatWeCannotHelp(string? car)
    {
        const string offTopic = SpecialistChooser.OffTopicId;

        var found = await new Chat(sent => Reply([IdOf(sent, Tyres)], about: 1)) { Specialist = offTopic }.AskAsync("so is that ok", [Lump], car);
        var today = await new Chat(null) { Specialist = offTopic }.AskAsync("so is that ok", [Lump], car);

        Assert.Equal(AgentRunStatuses.Completed, found.Status);
        Assert.Equal(Tyres, Assert.Single(found.Guides).Citation.SectionRef);
        Assert.Equal(AgentRunStatuses.OffTopic, today.Status);
        foreach (var reply in (string[])[Reply([], outcome: "no_source"), Reply([], outcome: "unclear"), "sorry", "THROWS"])
        {
            var nothing = await new Chat(_ => reply) { Specialist = offTopic }.AskAsync("so is that ok", [Lump], car);
            Assert.Equal((AgentRunStatuses.OffTopic, KerbscopeMultiAgentOrchestrator.OffTopicReply), (nothing.Status, nothing.Summary));
            Assert.Empty(nothing.Citations);
        }
    }

    /// <summary>A first question has nothing before it, so "off topic" is all there is to say, and no more calls are paid.</summary>
    [Fact]
    public async Task AFirstQuestionCalledOffTopic_IsNotLookedUp()
    {
        var chat = new Chat(sent => Reply([IdOf(sent, Tyres)])) { Specialist = SpecialistChooser.OffTopicId };

        var result = await chat.AskAsync("is a lump in a tyre dangerous");

        Assert.Equal(AgentRunStatuses.OffTopic, result.Status);
        Assert.Empty(chat.Ai.SentToTheWriter + chat.Ai.Sent);
    }

    /// <summary>What was asked about another car says nothing about this question.</summary>
    [Fact]
    public async Task AFollowUpCalledOffTopic_AfterAnotherCar_IsNotLookedUp()
    {
        var chat = new Chat(sent => Reply([IdOf(sent, Tyres)])) { Specialist = SpecialistChooser.OffTopicId };

        var result = await chat.AskAsync(new AgentRunRequest("so is that ok", "YP17 KRI", History: [new EarlierQuestion(Lump, RegistrationNumber: "LD21 VWI")]));

        Assert.Equal(AgentRunStatuses.OffTopic, result.Status);
        Assert.Empty(chat.Ai.SentToTheWriter + chat.Ai.Sent);
    }

    /// <summary>The question is probably not about the open car. So no car check is used, and the AI cannot choose a fact of the car.</summary>
    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task AFollowUpCalledOffTopic_LooksAtNoRecordOfTheOpenCar(bool aboutRecalls)
    {
        var chat = new Chat(sent => Reply([IdOf(sent, Tyres)], about: 1)) { Specialist = SpecialistChooser.OffTopicId };

        var result = await chat.AskAsync(new AgentRunRequest(
            "so is that ok", "YP17 KRI", RecallQuestion: aboutRecalls, History: [new EarlierQuestion(Lump, RegistrationNumber: "YP17 KRI")]));

        Assert.Equal(aboutRecalls ? AgentRunStatuses.OffTopic : AgentRunStatuses.Completed, result.Status);
        Assert.DoesNotContain(result.ToolReceipts, receipt => receipt.ToolName is "dvla_ves_lookup" or "dvsa_mot_history");
        Assert.DoesNotContain("mot.latest", chat.Ai.Sent, StringComparison.Ordinal);
    }

    /// <summary>That our own time ran out is nothing to tell somebody who asked about something else.</summary>
    [Fact]
    public async Task AFollowUpCalledOffTopic_WhenTheRunTakesTooLong_GetsTheShortReply()
    {
        var chat = new Chat(_ => "SLOW", mostSeconds: 1) { Specialist = SpecialistChooser.OffTopicId };

        var result = await chat.AskAsync("so is that ok", [Lump], "YP17 KRI");

        Assert.Equal((AgentRunStatuses.OffTopic, KerbscopeMultiAgentOrchestrator.OffTopicReply), (result.Status, result.Summary));
    }

    /// <summary>The records of the open car can be missing or down, and the question need not be about that car.</summary>
    [Fact]
    public async Task WhenTheFirstStepIsUnsure_ACarThatIsNotFound_StopsNothing()
    {
        const string unknown = "ZZ99 ZIZ";

        var found = await new Chat(sent => Reply([IdOf(sent, Tyres)], about: 1)) { Specialist = "unclear" }.AskAsync("so is that ok", [Lump], unknown);
        var nothing = await new Chat(_ => Reply([], outcome: "no_source")) { Specialist = "unclear" }.AskAsync("so is that ok", [Lump], unknown);

        Assert.Equal(Tyres, Assert.Single(found.Guides).Citation.SectionRef);
        Assert.Equal(AgentRunStatuses.TopicNeeded, nothing.Status);
    }

    [Theory]
    [InlineData("YP17 KRI")]
    [InlineData(null)]
    public async Task AQuestionTakenForALetter_GetsItsGuide_AndStillTheSameLetter(string? car)
    {
        const string question = "what should they write down about the lump in my tyre from a pothole";
        var letter = KerbscopeAgentCatalog.AdvocateLetterDrafterId;

        var found = await new Chat(sent => Reply([IdOf(sent, Tyres)])) { Specialist = letter }.AskAsync(question, car: car);
        var nothing = await new Chat(_ => Reply([], outcome: "no_source")) { Specialist = letter }.AskAsync(question, car: car);
        var broken = await new Chat(_ => "sorry") { Specialist = letter }.AskAsync(question, car: car);
        var today = await new Chat(null) { Specialist = letter }.AskAsync(question, car: car);

        Assert.NotNull(today.DraftLetter);
        Assert.Equal(Tyres, Assert.Single(found.Guides).Citation.SectionRef);
        Assert.StartsWith("A draft letter is ready for you to review.", found.Summary, StringComparison.Ordinal);
        Assert.All([found, nothing, broken], result => Assert.Equal((today.DraftLetter, true), (result.DraftLetter, result.RequiresHumanApproval)));
        Assert.All([nothing, broken], result => Assert.Equal(today.Summary, result.Summary));
    }

    [Fact]
    public async Task TheLetterButton_LooksNothingUp()
    {
        var chat = new Chat(_ => Reply([], outcome: "no_source"));

        await chat.AskAsync(new AgentRunRequest("Draft a letter", DealerLetter: true));

        Assert.Empty(chat.Ai.Sent);
    }

    [Fact]
    public async Task ARight_IsLookedUpWithoutBuyerRightsLaw_BeforeTheSellerIsKnown()
    {
        var sentToTheAi = string.Empty;
        var chat = new Chat(sent => { sentToTheAi = sent; return Reply([], outcome: "no_source"); }, searches: """{"searches":["the right to reject a car under the Consumer Rights Act","a lump in the tyre from a pothole"]}""") { Specialist = KerbscopeAgentCatalog.ConsumerRightsSpecialistId };

        await chat.AskAsync(new AgentRunRequest("Can I reject the car and get my money back?"));

        Assert.NotEmpty(IdOf(sentToTheAi, Tyres));
        Assert.DoesNotMatch(@"(?m)^guide\.\d+: CRA 2015", sentToTheAi);
    }

    [Fact]
    public async Task TheAi_ReadsAllOfAFoundGuide_AndNotOnlyWhatTheSearchReads()
    {
        var hit = (await new Chat(null).Data.SearchUkKnowledgeAsync("MOT 6.1.1 corroded chassis or sill", topK: 5)).Hits.First(guide => guide.SectionRef == "MOT 6.1.1");

        Assert.DoesNotContain("fractured", hit.SearchText!, StringComparison.Ordinal);
        Assert.Contains("fractured or likely to fail is Dangerous", FactFinder.Line(hit, new([])), StringComparison.Ordinal);
    }

    private static AgentHarnessOptions With(string? value) => AgentHarnessOptions.BindFrom(new ConfigurationBuilder()
        .AddInMemoryCollection(new Dictionary<string, string?> { ["AgentHarness:ChooseWith"] = value }).Build());

    private static string Reply(string[] facts, int about = 0, string outcome = "answered") => JsonSerializer.Serialize(new { facts, about, outcome });

    private static string IdOf(string sent, string section) => Regex.Match(sent, $@"(?m)^(guide\.\d+): {Regex.Escape(section)} ").Groups[1].Value;

    private static string Comparable(AgentRunResult result) => JsonSerializer.Serialize(new
    {
        result.Status, result.Summary, result.FactIds, result.Guides, result.Earlier, result.GoesOnFrom, result.Citations, result.Card,
        result.SynthesisMode, Receipts = result.ToolReceipts.Select(receipt => (receipt.ToolName, receipt.Succeeded, receipt.Summary).ToString())
    });

    /// <summary>The AI answers the same words differently from time to time, and a missed danger is the worst of it.</summary>
    [Theory]
    [InlineData("""{"facts":[],"about":1,"outcome":"no_source"}""")]
    [InlineData("""{"facts":["guide.1"],"about":1,"outcome":"no_source"}""")]
    [InlineData("sorry")]
    public async Task WhenTheAiChoosesNothing_ItIsAskedOnceMore(string first)
    {
        List<string> sent = [];
        var chat = new Chat(text => { sent.Add(text); return sent.Count == 1 ? first : Reply([IdOf(text, Tyres)], about: 1); });

        var result = await chat.AskAsync("so is that ok", [Lump]);

        Assert.Equal(Tyres, Assert.Single(result.Guides).Citation.SectionRef);
        Assert.Equal(2, sent.Count);
        Assert.Equal(sent[0], sent[1]);
    }

    private const string Nothing = """{"facts":[],"about":0,"outcome":"no_source"}""";

    [Theory]
    [InlineData(Nothing)]
    [InlineData("sorry")]
    public async Task TheAiIsNeverAskedAThirdTime(string always)
    {
        var asked = 0;
        await new Chat(_ => { asked++; return always; }).AskAsync("so is that ok", [Lump]);

        Assert.Equal(2, asked);
    }

    /// <summary>A second look costs money and time, so it needs a reason.</summary>
    [Theory]
    [InlineData("so is that ok", null, true)]
    [InlineData("qwzx vbnk", null, false)]
    [InlineData("how many miles has it done", "YP17 KRI", false)]
    public async Task WithAChoice_OrWithNoGuideToChoose_ThereIsNoSecondLook(string question, string? car, bool findsGuides)
    {
        var asked = 0;
        var chat = new Chat(sent =>
        {
            asked++;
            return car is not null ? Reply(["mot.latest"]) : findsGuides ? Reply([IdOf(sent, Tyres)], about: 1) : Nothing;
        });

        var result = await chat.AskAsync(question, findsGuides ? [Lump] : null, car);

        Assert.NotNull(result.Found);
        Assert.Equal(1, asked);
        Assert.Equal(findsGuides, result.Guides.Count > 0);
    }

    /// <summary>A reply that chose nothing is an answer. An error of the second look may not bring back today's path.</summary>
    [Theory]
    [InlineData("THROWS")]
    [InlineData("SLOW")]
    [InlineData("sorry")]
    [InlineData(Nothing)]
    public async Task WhenTheSecondLookGivesNothing_TheFirstReplyCounts(string second)
    {
        var asked = 0;
        var result = await new Chat(_ => ++asked == 1 ? Reply([], outcome: "unclear") : second, isSlow: second == "SLOW").AskAsync("so is that ok", [Lump]);

        Assert.Equal(2, asked);
        Assert.Equal(FindingOutcome.Unclear, result.Found?.Outcome);
    }

    [Fact]
    public async Task AnErrorOfTheService_GetsNoSecondLook()
    {
        var asked = 0;
        var result = await new Chat(_ => { asked++; return "THROWS"; }).AskAsync("so is that ok", [Lump]);

        Assert.Equal(1, asked);
        Assert.Null(result.Found);
    }

    [Fact]
    public async Task WhenThePersonLeavesDuringTheSecondLook_NothingAnswers()
    {
        using var person = new CancellationTokenSource();
        var asked = 0;
        var chat = new Chat(_ =>
        {
            if (++asked == 2)
            {
                person.Cancel();
                return "SLOW";
            }

            return Nothing;
        });

        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => chat.AskAsync(new AgentRunRequest("so is that ok", History: [new EarlierQuestion(Lump)]), person.Token));
        Assert.Equal(2, asked);
        // A person who leaves is no fault of the AI.
        Assert.DoesNotContain(chat.Log, line => line.Contains("second time", StringComparison.Ordinal));
    }

    /// <param name="reply">What the AI on trial says to what it got. Null for today's path.</param>
    /// <param name="searches">What the AI that writes the searches says. It writes none when this is null.</param>
    /// <param name="isSlow">The AI on trial never replies, so its time is short. Any other test gets plenty, or a busy computer fails it.</param>
    private sealed class Chat
    {
        private readonly KerbscopeMultiAgentOrchestrator _orchestrator;

        public Chat(Func<string, string>? reply, McpOptions? allowed = null, string? searches = null, bool isSlow = false, int? mostSeconds = null)
        {
            Ai = new(this, reply, searches);
            var clock = new FixedClock();
            var cars = new MockVehicleDataProvider(clock);
            var (multi, limits, dvla, dvsa) = (new MultiAgentOptions(), new AgentHarnessOptions { ChooseWith = reply is null ? ChooseFactsWith.Steps : ChooseFactsWith.FoundGuides }, new DvlaVesOptions(), new DvsaMotOptions());
            limits.MaximumRunDurationSeconds = mostSeconds ?? limits.MaximumRunDurationSeconds;
            Data = new(cars, cars, dvla, dvsa, new SeedCorpusKnowledgeStore(Path.Combine(AppContext.BaseDirectory, "data", "rag-seed")), clock);
            var harness = new KerbscopeAgentHarness(
                limits, allowed ?? new McpOptions(), Data, new CarVerifierMcpTools(cars, cars, dvla, dvsa, clock),
                [new LoggingAgentRunObserver(new Logger<LoggingAgentRunObserver>(Log))], Ai, logger: new Logger<KerbscopeAgentHarness>(Log), timeProvider: clock,
                finder: reply is null ? null
                    : new FactFinder(Ai, Data, logger: new Logger<FactFinder>(Log))
                    {
                        MostWritingTime = searches == "SLOW" ? TimeSpan.FromMilliseconds(200) : TimeSpan.FromSeconds(10),
                        MostTime = isSlow ? TimeSpan.FromSeconds(1) : TimeSpan.FromSeconds(10)
                    });
            _orchestrator = new(multi, new SpecialistChooser(multi, limits, Ai, logger: new Logger<SpecialistChooser>(Log)), harness);
        }

        public string Specialist { get; init; } = KerbscopeAgentCatalog.MotHistoryAnalystId;

        public UkVehicleDataMcpTools Data { get; }

        public StandIn Ai { get; }

        public List<string> Log { get; } = [];

        public Task<AgentRunResult> AskAsync(string question, string[]? earlier = null, string? car = null) =>
            AskAsync(new AgentRunRequest(question, car, History: earlier?.Select(said => new EarlierQuestion(said, RegistrationNumber: car)).ToArray()));

        public Task<AgentRunResult> AskAsync(AgentRunRequest request, CancellationToken person = default) => _orchestrator.RunAsync(request, cancellationToken: person);
    }

    private sealed class StandIn(Chat chat, Func<string, string>? reply, string? searches) : IChatClient
    {
        /// <summary>All that the AI on trial got.</summary>
        public string Sent { get; private set; } = string.Empty;

        public string SentToTheWriter { get; private set; } = string.Empty;

        public async IAsyncEnumerable<ChatResponseUpdate> GetStreamingResponseAsync(
            IEnumerable<ChatMessage> messages, ChatOptions? options = null, [EnumeratorCancellation] CancellationToken cancellationToken = default)
        {
            var asksFor = ((ChatResponseFormatJson)options!.ResponseFormat!).Schema!.Value.GetProperty("properties");
            await Task.Yield();
            if (asksFor.TryGetProperty("specialist", out _))
            {
                yield return new(ChatRole.Assistant, $$"""{"follows":"none","specialist":"{{chat.Specialist}}"}""");
                yield break;
            }

            if (asksFor.TryGetProperty("searches", out _))
            {
                SentToTheWriter = string.Join('\n', messages.Select(m => m.Text));
                if (searches == "SLOW")
                {
                    await Task.Delay(Timeout.Infinite, cancellationToken);
                }

                yield return searches == "THROWS" ? throw new HttpRequestException("529") : new(ChatRole.Assistant, searches ?? """{"searches":[]}""");
                yield break;
            }

            if (!asksFor.TryGetProperty("outcome", out _))
            {
                yield return new(ChatRole.Assistant, """{"facts":["source.1"]}""");
                yield break;
            }

            Sent = string.Join('\n', messages.Select(m => m.Text).Prepend(options.Instructions));
            var said = reply!(Sent);
            if (said == "SLOW")
            {
                await Task.Delay(Timeout.Infinite, cancellationToken);
            }

            yield return said == "THROWS" ? throw new HttpRequestException("529") : new(ChatRole.Assistant, said);
        }

        public Task<ChatResponse> GetResponseAsync(
            IEnumerable<ChatMessage> messages, ChatOptions? options = null, CancellationToken cancellationToken = default) =>
            GetStreamingResponseAsync(messages, options, cancellationToken).ToChatResponseAsync(cancellationToken);

        public object? GetService(Type serviceType, object? serviceKey = null) => null;

        public void Dispose()
        {
        }
    }

    private sealed class FixedClock : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => new(2026, 12, 20, 12, 0, 0, TimeSpan.Zero);
    }

    private sealed class Logger<T>(List<string> lines) : ILogger<T>
    {
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter) =>
            lines.Add($"{formatter(state, exception)} {exception}");
    }
}
