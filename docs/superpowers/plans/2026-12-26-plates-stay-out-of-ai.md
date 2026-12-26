# Keep every number plate out of AI requests (issue #275)

**What changes:** infra found two gaps by reading the code, and tests confirmed both.

1. **Older plates in small letters** ("a123 bcd", "abc 123d", "abz 1234") stayed in the question. They are now hidden. "45 mpg", "E10 car" and "in 2019" have the same shape, so a list of common words says what to keep.
2. **The facts sent with the question** were not checked. A tester can type a plate into an MOT item. The AI now gets the item without the plate. The person still sees the item as it was recorded.

**When the list is wrong:** a missing word hides a few harmless letters from the AI, which only chooses a topic or facts. A plate whose letters are a common word, such as "a123 car", stays when it is typed in small letters. In capitals it is hidden. A plate with only figures and one or two letters, such as "1 AB", has no shape we can tell from other text.

These are the only two places that call the AI: `SpecialistChooser` and `KerbscopeAgentHarness.TrySelectFactsAsync`.

## Cases and tests

`SpecialistChooserTests.cs`: each older shape in small letters, with and without spaces, and sentences that must stay the same. `FactAnswerHarnessTests.cs`: plates in an MOT item.

## Docs checked

- [`Regex.Replace` with a `MatchEvaluator`](https://learn.microsoft.com/dotnet/api/system.text.regularexpressions.regex.replace) and [`Group.Captures`](https://learn.microsoft.com/dotnet/api/system.text.regularexpressions.group.captures).

## Checks

`make check`, ReSharper, a fresh review, then `@codex review`.
