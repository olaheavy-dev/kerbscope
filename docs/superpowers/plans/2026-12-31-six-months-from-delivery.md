# Count the six months from the day of delivery (#593)

Two sentences said that the six months count from the purchase, or that a fault was there "at sale". [Section 19(14) and (15)](https://www.legislation.gov.uk/ukpga/2015/15/section/19) of the Consumer Rights Act 2015 count from the day of delivery, and have exceptions. The owner, 31 December 2026: "Use the corrected words (Recommended)". No lawyer has read them.

## What changes

- **The letter (`KerbscopeAgentHarness.cs`).** Its first sentence on a repair is now: "The fault appeared within six months of the day of delivery, so the law treats it as present when the vehicle was delivered, unless it is shown that it was not or this does not fit the kind of fault." The request after it stays.
- **The rights check (`JevVerifiers.cs`).** "presumed present at sale" is now "presumed present on the day of delivery".
- **The description for other AI assistants (`CarVerifierMcpTools.cs`) and the old prototype.** They said that a repair is for day 31 to six months. [Section 23](https://www.legislation.gov.uk/ukpga/2015/15/section/23) has no first day.

## Where a person sees it

Not on the website. The rights window asks "When did you get the car?" and "When did you first notice the fault?", and has its own words and its own letter. The changed sentences reach only a person or an assistant that calls our API or MCP server.

## When the new sentence could be untrue

The API and the MCP server ask for a purchase date and the date that the fault was reported, not for the day of delivery.

- **Delivered before the purchase date** (for example, the car came first and the sale was completed later): a fault can be inside six months of the purchase but outside six months of delivery. Then the sentence is untrue.
- **Reported before delivery:** the fault did not appear in the six months after delivery, so the sentence does not fit.
- **Delivered after the purchase date:** the sentence is true for a fault that appears after delivery, but our six months end too early. A person can get the words for a later fault and lose this help.
- **Reported later than it appeared:** the sentence stays true, but a fault that appeared in time and was reported late gets the words for a later fault.

A date of delivery in the API would solve the first three. That is a separate change (#618).

## Tests

- `AgentOrchestratorTests.cs`: the letter has the approved words, and no "six months of purchase".
- `JevVerifiersTests.cs` and `ConsumerRights.feature`: the summary has the new words.
- `McpToolsTests.cs`: the description has no "31 days".
- No picture test, because no page shows the words.
