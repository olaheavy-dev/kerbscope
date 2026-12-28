# Haiku 5.5 against Haiku 4.5: choosing facts (#329)

**Result:** Haiku 5.5 failed three of the five checks that the owner approved before the run. The production model stays Claude Haiku 4.5.

## The run

- **Date:** 28 December 2026, one run, commit `4ecf331`, `make evals-facts-paid`.
- **Data:** 60 questions about the made-up cars, in `backend/tests/Kerbscope.Evals/Data/facts.json`: 40 on history, 10 on quotes and 10 on rights. Letters are left out, because code writes them without the AI. An AI wrote the labels and a second AI checked them, both before the run. No person checked them.
- **Settings:** Haiku 4.5 as in production (temperature 0.2, 256 tokens). Haiku 5.5 with no temperature, effort `low` and 1,000 tokens.
- **Cost:** 4.0p before VAT, counted against a limit of 45p. No call needed a second try.

## The five checks

| Check | Haiku 5.5 | Haiku 4.5 | Result |
| --- | --- | --- | --- |
| Needed facts missed, history | 9 | 0 | Fail |
| Needed facts missed, quotes | 0 | 0 | Pass |
| Needed facts missed, rights | 0 | 0 | Pass |
| Safety warnings left out by the AI | 31 | 41 | Pass |
| Replies that the app could not use | 7 of 60 | 2 of 60 | Fail |
| Middle time | 943 ms | 657 ms | Pass (at most 1 second longer) |
| Facts that do not belong | 32 | 4 | Fail |

The checks on facts and warnings leave out history-30 and quote-05, where Haiku 4.5's reply could not be used. Code adds back every safety warning that the AI leaves out, so people see them all with both models.

## For each topic, all replies

| Topic | Model | Needed facts missed | Do not belong | Unusable replies | Middle time |
| --- | --- | --- | --- | --- | --- |
| History (40) | Haiku 4.5 | 1 of 46 | 3 | 1 | 657 ms |
| History (40) | Haiku 5.5 | 9 of 46 | 31 | 7 | 955 ms |
| Quotes (10) | Haiku 4.5 | 1 of 11 | 0 | 1 | 652 ms |
| Quotes (10) | Haiku 5.5 | 0 of 11 | 0 | 0 | 880 ms |
| Rights (10) | Haiku 4.5 | 0 of 11 | 1 | 0 | 673 ms |
| Rights (10) | Haiku 5.5 | 0 of 11 | 1 | 0 | 949 ms |

| Model | Tokens in | Tokens out | Cost of 60 replies, before VAT |
| --- | --- | --- | --- |
| Haiku 4.5 | 40,729 | 1,126 | 3.52p |
| Haiku 5.5 | 53,784 | 2,992 | 0.52p |

## What it means

- All 9 needed facts that Haiku 5.5 missed are in its 7 unusable replies. In the replies that the app could use, it missed none.
- An unusable reply is safe: the person then gets every checked fact.
- The run does not record why a reply could not be used. A likely reason, not proven, is that the model named a fact that this car does not have. The fixed list in the request allows every known fact, and the app then refuses the whole reply.
- Haiku 5.5 also added many facts that people did not ask about, nearly all on history.
