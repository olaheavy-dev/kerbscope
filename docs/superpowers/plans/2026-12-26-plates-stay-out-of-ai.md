# Keep every number plate out of AI requests (issue #275)

**What changes:** infra found two gaps by reading the code, and tests confirmed both.

1. **Older plates in small letters** ("a123 bcd", "abc 123d", "abz 1234") stayed in the question. They are now hidden. So are plates split by a dot, a slash, an underscore or a dash, and a second plate right after another match ("x5 abz 1234").
2. **The facts sent with the question** were not checked. A tester can type a plate into an MOT item. The AI now gets the item without the plate. The person still sees the item as it was recorded.

"45 mpg", "e10 car" and "BMW 320D" have the shape of an older plate, so two lists say what to keep: ordinary words, and car terms such as DPF, PCP and TDI. A missing word can hide the subject of a question from the AI. It only chooses a topic or facts, so it cannot write a wrong figure, but it may choose a less useful fact.

**What can still get through:**

- An older plate, or a current one split as "my 12 car", with only ordinary words as its letters, in small or mixed letters and with a gap ("a123 car"). In capitals it is hidden.
- An older plate with a car term as its letters, in any case ("BMW 123D", "A123 TDI").
- A plate with only figures and one to three letters ("1 AB", "123 BCD"), unless it has an I or a Z before the figures.
- A plate that looks like a model name ("IX35"), an odd split ("LD2 1VWI"), other punctuation between the parts, such as a comma or a colon, and an I typed for a 1.

The car being checked is always found by its own plate, whatever its shape. The privacy page says "most other text that looks like one. We can miss some", which stays true.

These are the only two places that call the AI: `SpecialistChooser` and `KerbscopeAgentHarness.TrySelectFactsAsync`.

## Cases and tests

`SpecialistChooserTests.cs`: each older shape in small letters, with and without spaces, and sentences that must stay the same, plates next to each other, and very short plates. `FactAnswerHarnessTests.cs`: plates in an MOT item.

## Docs checked

- [`Regex.Match` from a position](https://learn.microsoft.com/dotnet/api/system.text.regularexpressions.regex.match) and [`Group.Captures`](https://learn.microsoft.com/dotnet/api/system.text.regularexpressions.group.captures).

## Checks

`make check`, ReSharper, a fresh review, then `@codex review`.
