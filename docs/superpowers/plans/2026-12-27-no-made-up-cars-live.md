# No made-up cars outside testing (issue #314)

**What changes:** the made-up cars exist only when the server runs as "Development" or "Testing". Any other server stops at the start when it could show a car that is not real.

## Rules

1. With no DVLA key and no DVSA key, the server stops and names the settings to fill in.
2. With DVLA's test service (its "UAT" address), the server stops too, because that service has test cars only.
3. The reason never holds a key.
4. There is no setting that turns the made-up cars on for a live server. The owner said that recruiters get real number plates.
5. Superseded by [#404](2026-12-29-provider-keys.md). A live server now needs both services. It never fills a gap with made-up records.
6. A live page, and the tools that other assistants read, never name a made-up number plate as an example.
7. "Our own testing" has one meaning in the code: Development or Testing. Only there does the server trust the test user header.

## Tests

`MadeUpCarsTests.cs`: no keys, DVLA's test service by either setting, both live services, a missing or blank setting, half of the DVSA settings, words in place of a key, our own testing, the test user header, and the words of the tools for other assistants. The browser journeys run as "Testing".

## Docs checked

- [ASP.NET Core environments](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/environments): a server with no environment set runs as "Production", so the safe choice is the default.
