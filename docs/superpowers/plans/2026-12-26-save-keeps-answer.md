# A failed save must not lose the answer (issue #264)

**What changes:** for a signed-in person, the API saves a car check or an answer before it shows it. When the database was down, the person got an error, and when it never replied they waited until the request timed out. Now the person waits at most 5 seconds for the save. If it fails, the result still shows, and the log says so.

A frozen database can take a minute to react when the code tells it to stop (a fresh review measured this on a real one). So the wait has its own limit, and the save ends in the background. It can still finish the write, so the log says that the result "may not" have been saved.

The log holds only the kind of error and the database's five-character error code, because its text can hold a number plate or a question. If the person cancels, the request stops as before. The page does not say that a check was saved, so nothing on it becomes untrue. When saving gets a button (#160), that button must say when it failed.

## Cases and tests

`SaveFailureTests.cs`: a database that refuses, one that freezes and ignores the request to stop (all three routes), a normal and a streamed answer, a cancelled request, and no private data in the log.

## Docs checked

- [`CancellationTokenSource.CreateLinkedTokenSource`](https://learn.microsoft.com/dotnet/api/system.threading.cancellationtokensource.createlinkedtokensource): one token that ends with the request or with our own time limit.
- [`Task.WaitAsync`](https://learn.microsoft.com/dotnet/api/system.threading.tasks.task.waitasync): stops waiting after a time, while the work goes on.

## Checks

`make check`, ReSharper, a fresh review, then `@codex review`.
