using Kerbside.Agents.Harness;

namespace Kerbside.UnitTests;

public sealed class LetterRecipientTests
{
    [Theory]
    [InlineData("can you put together an email to the garage saying im not happy, they serviced it badly", true)]
    [InlineData("How do I take my complaint to the ombudsman?", true)]
    [InlineData("I want to complain about an MOT tester", true)]
    [InlineData("Reply to the DVLA letter", true)]
    [InlineData("Send the DVLA a letter", true)]
    [InlineData("Draft a letter to my insurer", true)]
    [InlineData("Draft a rejection letter", false)]
    [InlineData("Draft a letter to the dealer. I paid £300 to the garage to find the fault", false)]
    [InlineData("Write to the dealer and say I will go to the ombudsman", false)]
    [InlineData("Write to the garage that sold me the car, it is faulty", false)]
    [InlineData("Draft a letter, the garage says the gearbox has failed", false)]
    [InlineData("Draft a rejection letter, the MOT tester found rust", false)]
    [InlineData(null, false)]
    public void KnowsWhenALetterIsNotForTheDealer(string? message, bool expected) =>
        Assert.Equal(expected, LetterRecipient.IsSomeoneElse(message));
}
