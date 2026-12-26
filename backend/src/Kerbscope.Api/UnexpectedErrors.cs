using System.Diagnostics;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;

namespace Kerbscope.Api;

/// <summary>
/// The one place for errors that nothing else handled. The reply has a reference (<c>traceId</c>) that
/// is also in the log. An error's own text is never logged or sent, because it can hold a number plate
/// or a question. Its type, and where it happened, are enough to find it.
/// </summary>
public sealed class UnexpectedErrors(ILogger<UnexpectedErrors> logger) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext httpContext, Exception exception, CancellationToken cancellationToken)
    {
        // A request that the server could not read is not our fault, so it keeps its own status.
        if (exception is BadHttpRequestException unreadable)
        {
            httpContext.Response.StatusCode = unreadable.StatusCode;
            return true;
        }

        var reference = Log(logger, httpContext, exception);
        httpContext.Response.StatusCode = StatusCodes.Status500InternalServerError;
        httpContext.Response.Headers.CacheControl = "no-store";
        // Written here, because the built-in writer sends nothing to a request that asks for a stream.
        await httpContext.Response.WriteAsJsonAsync(
            new ProblemDetails
            {
                Title = "Something went wrong",
                Status = StatusCodes.Status500InternalServerError,
                Detail = "Kerbscope could not do that just now. Try again in a few minutes.",
                Extensions = { ["traceId"] = reference }
            },
            options: null,
            "application/problem+json",
            cancellationToken);
        return true;
    }

    /// <returns>The reference that finds this error in the log.</returns>
    public static string Log(ILogger logger, HttpContext httpContext, Exception error)
    {
        var reference = Activity.Current?.TraceId.ToString() ?? httpContext.TraceIdentifier;
        // The error handler clears the endpoint, and keeps it here.
        var endpoint = httpContext.Features.Get<IExceptionHandlerFeature>()?.Endpoint ?? httpContext.GetEndpoint();
        logger.LogError(
            "Unexpected error {TraceId} at {Endpoint}: {ExceptionTypes}\n{StackTrace}",
            reference,
            endpoint?.DisplayName ?? "no endpoint",
            string.Join(" from ", TypesOf(error)),
            error.StackTrace);
        return reference;
    }

    private static IEnumerable<string> TypesOf(Exception? error)
    {
        for (; error is not null; error = error.InnerException)
        {
            yield return error.GetType().Name;
        }
    }
}
