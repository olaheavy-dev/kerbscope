using Kerbside.Agents.Harness;

namespace Kerbside.UnitTests;

public sealed class LetterRecipientTests
{
    [Theory]
    [InlineData("can you put together an email to the garage saying im not happy, they serviced it badly")]
    [InlineData("How do I take my complaint to the ombudsman?")]
    [InlineData("I got a fake letter, escalate to the ombudsman")]
    [InlineData("I want to complain about an MOT tester")]
    [InlineData("Reply to the DVLA letter")]
    [InlineData("Send the DVLA a letter")]
    [InlineData("Draft a DVLA letter")]
    [InlineData("Email the garage")]
    [InlineData("Write to the garage and ask for a refund for the bad service")]
    [InlineData("The dealer was fine. Write to the garage that broke my gearbox")]
    [InlineData("Draft a letter to the DVLA, I sold my old car to a dealer")]
    [InlineData("Write to my insurer, I reported the crash to the dealer")]
    [InlineData("Write to the warranty company about my rejected claim")]
    [InlineData("how do i word a chargeback request to my bank")]
    public void ALetterToSomeoneElse(string message) =>
        Assert.Equal(LetterRecipient.SomeoneElse, LetterRecipientReader.Read(message));

    [Theory]
    [InlineData("Write to the previous owner to ask about the service history")]
    [InlineData("Draft a letter to Halfords about a bad battery fitting")]
    [InlineData("draft a letter to halfords about a bad battery fitting")]
    [InlineData("Email Halfords about the battery")]
    [InlineData("Draft a letter to him, I will go to the police")]
    [InlineData("Draft a letter to the man, the car was an insurance write-off")]
    [InlineData("Write him a message rejecting the car")]
    public void ALetterToANameWeDoNotKnow(string message) =>
        Assert.Equal(LetterRecipient.Unknown, LetterRecipientReader.Read(message));

    [Theory]
    [InlineData(null)]
    [InlineData("Draft a rejection letter")]
    [InlineData("Draft a Consumer Rights Act 2015 complaint or rejection letter for this vehicle")]
    [InlineData("DRAFT A REJECTION LETTER")]
    [InlineData("Letter to dealer, reg plate LD21 VWG, gearbox failed")]
    [InlineData("I need a letter to send to the dealer")]
    [InlineData("Write a letter to demand a refund")]
    [InlineData("Draft a letter to the dealer. I paid £300 to the garage to find the fault")]
    [InlineData("Write to the dealer and say I will go to the ombudsman")]
    [InlineData("Write to the garage that sold me the car, it is faulty")]
    [InlineData("Draft a letter to the finance company")]
    [InlineData("Draft a letter to Smith Motors, and say I will go to the ombudsman")]
    [InlineData("Draft a complaint letter, I took it to a garage and the gearbox has failed")]
    [InlineData("Draft a letter, I took the car to my mechanic and he found a cracked block")]
    [InlineData("Draft a rejection letter and say I will complain to trading standards")]
    [InlineData("Draft a letter, the car was an insurance write-off")]
    [InlineData("Draft a rejection letter, the MOT tester found rust")]
    [InlineData("Draft a letter to the private seller, I will go to the police")]
    public void ALetterToTheDealerOrNobodyNamed(string? message) =>
        Assert.Equal(LetterRecipient.Dealer, LetterRecipientReader.Read(message));
}
