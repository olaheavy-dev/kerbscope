using System.Text.RegularExpressions;

namespace Kerbscope.Core.Rag;

/// <summary>
/// People write "sub-frame", "sub frame" and "subframe". Search and the choice of parts read each of these as one word, in
/// the question and in the passage. Nobody sees the result.
/// </summary>
internal static partial class OneSpelling
{
    [GeneratedRegex(@"\bsub[\s-]*frames?\b", Options)]
    private static partial Regex Subframe();

    [GeneratedRegex(@"\bseat[\s-]*belts?\b", Options)]
    private static partial Regex SeatBelt();

    [GeneratedRegex(@"\blog[\s-]*books?\b", Options)]
    private static partial Regex LogBook();

    [GeneratedRegex(@"\bwrit(?:e|ten)[\s-]*offs?\b", Options)]
    private static partial Regex WriteOff();

    [GeneratedRegex(@"\b(?:rust(?:y|ed|ing|s)?|corro(?:ded|des|ding))\b", Options)]
    private static partial Regex Rust();

    [GeneratedRegex(@"\binsurers\b", Options)]
    private static partial Regex Insurers();

    // Our passage on tyres says "tyre", and only a tyre has a sidewall.
    [GeneratedRegex(@"\bside[\s-]*walls?\b", Options)]
    private static partial Regex Sidewall();

    // The one name goes at the end, once. The words stay, because "low emission" can also be in a question with no "zone".
    [GeneratedRegex(@"\b(?:ulez|lez|caz|clean[\s-]*air[\s-]*zone|(?:ultra[\s-]*)?low[\s-]*emissions?[\s-]*zone)s?\b", Options)]
    private static partial Regex CleanAirZone();

    // The number matches nothing in a search, so it goes.
    [GeneratedRegex(@"\beuro[\s-]*\d\b", Options)]
    private static partial Regex Euro();

    [GeneratedRegex(@"\bdealer(?:s|ships?)\b", Options)]
    private static partial Regex Dealer();

    [GeneratedRegex(@"\btotal[\s-]*loss(?:es)?\b", Options)]
    private static partial Regex TotalLoss();

    // "Cats" is an animal. In "is a cat a big repair" the last "a" is an article, because a word such as "a" stands before
    // "cat". "Is cat a dangerous" and "is a cat a car safe" ask about the category.
    [GeneratedRegex(@"\bcat(?:[\s.-]*(?=[bcdn]\b)|[\s.-]+(?=s\b)|[.-]?(?=a\b)|(?<!\b(?:a|the|my|your)\s+cat)\s+(?=a\b)|\s+(?=(?-i:A)\b|a\s*(?:$|[?!.,]|(?:cars?|vans?|vehicles?|or|and)\b)))", Options)]
    private static partial Regex Category();

    [GeneratedRegex(@"\broad[\s-]*tax\b", Options)]
    private static partial Regex RoadTax();

    [GeneratedRegex(@"\bombudsmen\b", Options)]
    private static partial Regex Ombudsmen();

    [GeneratedRegex(@"\bcomplain(?:s|ed|ing|ts)?\b", Options)]
    private static partial Regex Complain();

    [GeneratedRegex(@"\btelephone\b", Options)]
    private static partial Regex Phone();

    [GeneratedRegex(@"\bon[\s-]line\b", Options)]
    private static partial Regex Online();

    [GeneratedRegex(@"\bcredit[\s-]*cards?\b", Options)]
    private static partial Regex CreditCard();

    [GeneratedRegex(@"\bhire[\s-]*purchase\b", Options)]
    private static partial Regex HirePurchase();

    [GeneratedRegex(@"\bcancel(?:ed|ing)\b", Options)]
    private static partial Regex Cancel();

    // "Half" is the word of the passages on ending a finance agreement.
    [GeneratedRegex(@"\b(?:fifty|50)\s*(?:%|per\s?cent\b)", Options)]
    private static partial Regex Half();

    [GeneratedRegex(@"\b(?:six|6)[\s-]*months?\b", Options)]
    private static partial Regex SixMonths();

    private const RegexOptions Options = RegexOptions.IgnoreCase | RegexOptions.CultureInvariant;

    /// <summary>
    /// A person's own words. "Total loss" is two words of the note on write-offs, so it counts as much as before. Only here
    /// "dealership" is "dealer": the note on buying online has "dealership" in its text, and it must not answer each
    /// question about a dealer.
    /// </summary>
    public static string OfQuestion(string text) => Dealer().Replace(TotalLoss().Replace(Of(text), "insurer writeoff"), "dealer");

    /// <summary>Words of our passages for what a question describes in other words, such as "cancel" for "changed my mind".</summary>
    public static string AlsoAsks(string text)
    {
        text = Of(text);
        string?[] also =
        [
            GiveBack().IsMatch(text) ? Early().IsMatch(text) && !ContractHire().IsMatch(text) ? "terminate" : "return" : null,
            ChangedMind().IsMatch(text) ? "cancel" : null,
            HomeDelivery().IsMatch(text) ? "distance delivery" : null,
            BoughtAtADistance().IsMatch(text) ? "at a distance online" : null,
            NoFault().IsMatch(text) ? "without a fault" : null,
            (HomeDelivery().IsMatch(text) || BoughtAtADistance().IsMatch(text)) && NamesAFault(text) ? "faulty reject" : null
        ];
        return string.Join(' ', also.Where(words => words is not null));
    }

    // Personal contract hire is a lease. The right to end a hire purchase agreement early does not cover it.
    [GeneratedRegex(@"\b(?:pch|contract[\s-]+hire|leas(?:e|ed|ing))\b", Options)]
    private static partial Regex ContractHire();

    /// <summary>After months, the rule on the first six months fits better than the one on the first 30 days.</summary>
    public static bool CountsMonths(string text) => Months().IsMatch(text);

    [GeneratedRegex(@"\bmonths\b", Options)]
    private static partial Regex Months();

    /// <summary>"Broke down" and "blew up", but not "no fault". A word that is not here only leaves the order as it was.</summary>
    public static bool NamesAFault(string text) => Fault().IsMatch(NoFault().Replace(text, " "));

    [GeneratedRegex(@"\b(?:no|not|without|isn['’]?t|wasn['’]?t)\s+(?:(?:a|an|any|the|single|actually|really|have|has|had)\s+)*(?:faults?|faulty|defects?|defective|issues?|problems?)\b|\b(?:nothing|not\s+anything)(?:['’]?s|\s+is|\s+was)?\s+(?:actually\s+|really\s+)?wrong\b", Options)]
    private static partial Regex NoFault();

    [GeneratedRegex(
        @"\b(?:fault(?:s|y)?|defect(?:s|ive)?|problems?|issues?|wrong|breakdown|bro(?:ke|ken)|break(?:s|ing)?|bust(?:ed)?|fail(?:s|ed|ing|ure)?|gone|went|" +
        @"blew|blown|died|dead|conked|packed\s+(?:up|in)|seized|snapped|cracked|slip(?:s|ping|ped)?|leak(?:s|ed|ing)?|smok(?:e|es|ing)|knock(?:s|ing)?|" +
        @"nois(?:e|y)|rattl(?:e|es|ing)|judder(?:s|ing)?|overheat(?:s|ed|ing)?|misfir(?:e|es|ing)|stall(?:s|ed|ing)?|rotten|corrosion|worn|(?:won|doesn|didn)['’]?t\s+(?:start|work|go)|" +
        @"not\s+(?:start|work)(?:ing)?|warning\s+light|light\s+(?:came\s+|is\s+|comes\s+)?on|reject(?:s|ed|ing)?)\b", Options)]
    private static partial Regex Fault();

    [GeneratedRegex(@"\bearly\b", Options)]
    private static partial Regex Early();

    [GeneratedRegex(@"\bhome[\s-]+delivery\b|\bdelivered\s+to\s+(?:my|our)\s+(?:home|house|door|address)\b", Options)]
    private static partial Regex HomeDelivery();

    [GeneratedRegex(@"\b(?:hand|handed|handing|give|gave|giving|send|sending)\s+(?!me\b|us\b)(?:\w+\s+){0,4}back\b", Options)]
    private static partial Regex GiveBack();

    [GeneratedRegex(@"\bchang(?:e|ed|ing)\s+(?:(?:my|our)\s+)?minds?\b", Options)]
    private static partial Regex ChangedMind();

    private const string Buying = @"\b(?:buy|buying|bought|order|ordered|ordering|purchased?|pay|paying|paid|deposit|reserved?)\b";

    private const string Channel = @"(?:by|over|on|via|through|using|with|from|in)\s+(?:(?:the|a|an|my|their|his|her|dealer['’]?s?)\s+){0,2}(?:phone|app|website)\b";

    // A way to buy, not a word: people also phone a dealer about a fault, and see a car online before they visit. So a phone,
    // an app or a website counts only beside a word about buying, with no new clause between them.
    [GeneratedRegex(
        @"(?<!\b(?:saw|seen|see|found|find|advert|advertised|listed|looked|looking|reviews?)\s+(?:\w+\s+){0,4})\b(?:online|internet)\b" +
        @"|\bunseen\b|\bwithout\s+(?:\w+\s+){0,2}(?:seeing|viewing|visiting|seen|viewed|visited)\b" +
        @"|\bdistance[\s-]+(?:sales?|sell(?:ing|er)?|contracts?|buying|purchases?)\b|\bat\s+a\s+distance\b" +
        "|" + Buying + @"(?:\s+(?!(?:and|but|then|so|when|after|is|was|he|she|they|dealer|said|says|told)\b)[\w£,.]+){0,6}?\s+" + Channel +
        "|" + Channel + @"[\s,]+(?:(?:i|we|have|had|just)\s+){0,3}" + Buying, Options)]
    private static partial Regex BoughtAtADistance();

    public static string Of(string text)
    {
        text = Subframe().Replace(text, "subframe");
        text = SeatBelt().Replace(text, "seatbelt");
        text = LogBook().Replace(text, "logbook");
        text = WriteOff().Replace(text, "writeoff");
        text = Insurers().Replace(text, "insurer");
        text = Rust().Replace(text, "corrosion");
        text = CleanAirZone().IsMatch(text) ? $"{text} cleanair zone" : text;
        text = Euro().Replace(text, "euro");
        text = Category().Replace(text, "category ");
        text = RoadTax().Replace(text, "road tax");
        text = Ombudsmen().Replace(text, "ombudsman");
        text = Complain().Replace(text, "complaint");
        text = Phone().Replace(text, "phone");
        text = Online().Replace(text, "online");
        text = CreditCard().Replace(text, "credit card");
        text = HirePurchase().Replace(text, "hire purchase");
        text = Cancel().Replace(text, "cancelled");
        text = Half().Replace(text, "half ");
        text = SixMonths().Replace(text, "six months");
        return Sidewall().Replace(text, "tyre");
    }
}
