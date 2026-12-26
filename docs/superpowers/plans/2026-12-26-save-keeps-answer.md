# A failed save must not lose the answer (issue #264)

**What changes:** for a signed-in person, the API saves a car check or an answer before it shows it. When the database was down, the person got an error, and when it never replied they waited until the request timed out. Now the save has 5 seconds. If it fails, the result still shows, and the log says so.

The log holds only the kind of error, because its text can hold a number plate or a question. If the person cancels, the request stops as before. The page does not say that a check was saved, so nothing on it becomes untrue. When saving gets a button (#160), that button must say when it failed.

## Cases and tests

`SaveFailureTests.cs`: a database that refuses, one that never replies, a normal and a streamed answer, a cancelled request, and no private data in the log.

## Docs checked

- [`CancellationTokenSource.CreateLinkedTokenSource`](https://learn.microsoft.com/dotnet/api/system.threading.cancellationtokensource.createlinkedtokensource): one token that ends with the request or with our own time limit.

## Checks

`make check`, ReSharper, a fresh review, then `@codex review`.
