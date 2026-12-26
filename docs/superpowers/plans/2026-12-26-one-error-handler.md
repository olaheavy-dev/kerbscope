# One handler for unexpected errors in the API (issue #265)

**What changes:** when the code itself goes wrong, the API replied with an empty 500 in production, and in development with a page that shows the error's text and the code. The framework also logged the error's full text, which can hold a number plate.

Now `UnexpectedErrors` handles them all. The reply is problem details (RFC 9457) with plain words and a `traceId`. The log has the same id, the kind of error, the route and where in the code it happened. It never has the error's own text, also when the person leaves just before or during the reply.

MCP tools and resources go through the same code, because the MCP library catches their errors itself and logs its text. Its own log lines are switched off: they repeat what a caller sent.

A streamed answer that breaks halfway cannot turn into an error reply, because the stream has started. It ends without a result, the page says that it could not answer, and the log has the error.

Replies that we write ourselves (400, 404 and 503) stay the same. A request that the server cannot read stays a 400. In development it no longer shows the code. The page keeps its own message for every 500, so the reference is for the log for now. Showing it on the page goes with #266.

## Cases and tests

`UnexpectedErrorTests.cs`: production and development, callers that ask for JSON, a stream or HTML, an unreadable request, a stream that breaks halfway, an MCP tool or resource that breaks or times out, a person who drops the connection before or during the reply (over a real connection), and nothing private in the reply or the log.

**Not covered:** the .NET HTTP client and its retry library still log the text of a failed call to another service. A fresh review tried a dropped connection, a 500 and broken JSON, and found no plate in it. #268 now asks for a test of it.

## Docs checked

- [Handle errors in ASP.NET Core](https://learn.microsoft.com/aspnet/core/fundamentals/error-handling?view=aspnetcore-11.0#iexceptionhandler): `IExceptionHandler`, and the fallback that `UseExceptionHandler` needs. We do not use `AddProblemDetails`: in .NET 11 it also adds the JSON reader's own text to a 400, and the page would show it.
- [Diagnostics are suppressed for handled errors](https://learn.microsoft.com/aspnet/core/breaking-changes/10/exception-handler-diagnostics-suppressed?view=aspnetcore-11.0): why the framework no longer logs the error's text as well.
- [Handle errors in APIs](https://learn.microsoft.com/aspnet/core/fundamentals/error-handling-api?view=aspnetcore-11.0): `ThrowOnBadRequest`, and the built-in writer, which skips a caller that does not accept JSON.

## Checks

`make check`, ReSharper, a fresh review, then `@codex review`.
