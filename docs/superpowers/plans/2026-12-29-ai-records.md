# Record each AI call in Langfuse (#267)

> **For any coding agent:** follow `AGENTS.md`: tests first, a fresh review, then the pull request.

**Goal:** the owner sees how long each AI call takes, how often it fails and what it costs, and no question, answer or number plate leaves our server.

**Decided:** the owner chose "Langfuse now, on the live site" on 27 December 2026 (#267): send the time, model, tokens, cost and result, and leave out the question, the number plate and the answer. Our own count stays the source for the daily limit (#280).

## How it works

- **One record for each AI call**, made in `MeteredChatClient`, which already has the model, the tokens, the cost and the time. A record holds only: the name of the step (from a fixed list in our code), the version of its instruction text, the model, tokens in and out, the cost in dollars (Langfuse counts in dollars) and in pounds, the time, and a result from a fixed list, for example answered, refused, stopped early, timed out, or daily limit reached. A call that a limit stopped is recorded once in a UK day for each reason.
- **A list of allowed fields.** A test fails when a record has a field that is not in the list, and when any text of a question, an answer, a plate or an error message is in one.
- **Its own sender.** A second OpenTelemetry `TracerProvider` that listens only to these records, so no web request, address or database trace can reach Langfuse. It cannot use `AddOtlpExporter` beside our `UseOtlpExporter` ([OpenTelemetry .NET](https://github.com/open-telemetry/opentelemetry-dotnet/blob/main/src/OpenTelemetry.Exporter.OpenTelemetryProtocol/README.md)), so it adds the exporter to its own provider. No new package. A record has no parent, because its parent is a web request that is not sent.
- **Langfuse's address:** `{BaseUrl}/api/public/otel/v1/traces`, over HTTP. The headers are `Authorization: Bearer <secret key>`, `langfuse-project-id` and `x-langfuse-ingestion-version: 4` ([Langfuse](https://langfuse.com/integrations/native/opentelemetry)).
- **Settings:** `Langfuse:BaseUrl`, `Langfuse:ProjectId` and `Langfuse:SecretKey`. The key can come from a file, as our other keys do. With no key, nothing is sent and nothing changes, whatever the other two say. With a key and no address or project id, the app says so and stops at the start. The live server needs no new file to leave it off.
- **Langfuse is never in the way.** When it is slow, down or refuses the key, the answer to a person takes no longer and does not fail.

## Before it is switched on

1. The Privacy page names Langfuse. The owner approves the words.
2. Infra puts the key on the server.
3. One real record is sent and looked at.

## Tests

- Against a small stand-in server: the address, the headers, and one record for a call that is answered, refused, stopped early and over the daily limit.
- No secret text: a question with a plate and a key goes through every one of these results, and none of it is in the bytes sent, in a log or in our other traces.
- Langfuse down, slow and refusing: the answer comes as before.
- Settings: none, all, and each part missing.
