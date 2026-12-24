# Decisions

Hard-to-reverse decisions get a numbered record in this folder (template: [0001](0001-record-decisions.md)). Easily reversible ones get a line in the register below. Accepted records aren't rewritten: a new record supersedes an old one.

## Records

| No. | Decision | Status |
| --- | --- | --- |
| [0001](0001-record-decisions.md) | Record decisions in this folder | Accepted |
| [0002](0002-start-from-house-template.md) | Start from the house template layers | Accepted |
| [0003](0003-use-dotnet-11-backend.md) | Use .NET 11 for the Kerbside backend | Accepted |
| [0004](0004-rag-corpus-and-hybrid-retrieval.md) | Restrict RAG corpus to OGL 3.0 primary sources and hybrid retrieval | Accepted |
| [0005](0005-checked-facts-answers.md) | Build answers from checked facts | Accepted |

## Register

| Date | Choice | Why |
| --- | --- | --- |
| 2026-12-24 | Wait up to 15 seconds for each DVLA or DVSA request, and 130 seconds for the API (#60) | Defaults chosen while building. A slow provider should not hold the page for the 100 seconds .NET waits by default. The API wait is just over the 120 seconds an assistant run may take, which is now the most the settings allow. |
| 2026-12-24 | Retry DVLA and DVSA once, and never when they say to slow down (#60) | Default chosen while building. The shared retry rules send up to four requests and can stop sending at all for a few seconds, which made a real outage look like a crash. |
| 2026-12-24 | A private sale gets an explanation and no letter (#53) | The owner chose "Explain, no letter": it makes no legal claim without a source. A misrepresentation letter would need new legal sources first. |
| 2026-12-24 | People choose the seller type; it is never assumed or worked out from their message (#53, #70) | The owner chose "Make people choose" after guessing from the message failed three reviews. A chosen type always decides. With none chosen, a message that mentions a private sale gets a question first. The payment method follows the same rule and is never assumed to be cash (#75). |
