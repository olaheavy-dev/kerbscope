using System.Diagnostics;
using System.Text;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using ModelContextProtocol;
using ModelContextProtocol.Protocol;
using ModelContextProtocol.Server;

namespace Kerbscope.Api;

/// <summary>
/// The one place for errors that nothing else handled. The reply has a reference (<c>traceId</c>) that
/// is also in the log. An error's own text is never logged or sent, because it can hold a number plate
/// or a question. Its type, and where it happened, are enough to find it.
/// </summary>
public sealed class UnexpectedErrors(ILogger<UnexpectedErrors> logger) : IExceptionHandler
{
    private const string Advice = "Kerbscope could not do that just now. Try again in a few minutes.";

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
        if (httpContext.RequestAborted.IsCancellationRequested)
        {
            return true;
        }

        httpContext.Response.Headers.CacheControl = "no-store";
        // Written here, because the built-in writer sends nothing to a request that asks for a stream.
        // No token: when the person leaves during this, a cancelled write would throw, and the framework
        // would then log the first error with its text.
        await httpContext.Response.WriteAsJsonAsync(
            new ProblemDetails
            {
                Title = "Something went wrong",
                Status = StatusCodes.Status500InternalServerError,
                Detail = Advice,
                Extensions = { ["traceId"] = reference }
            },
            options: null,
            "application/problem+json",
            CancellationToken.None);
        return true;
    }

    /// <summary>For a reply that has already started. A person who leaves is not an error.</summary>
    /// <returns>The reference for a person who is still there, or null.</returns>
    public static string? LogAfterStart(ILogger logger, HttpContext httpContext, Exception error)
    {
        var hasLeft = httpContext.RequestAborted.IsCancellationRequested;
        if (hasLeft && error is (OperationCanceledException or IOException))
        {
            return null;
        }

        var reference = Log(logger, httpContext, error);
        return hasLeft ? null : reference;
    }

    /// <summary>The MCP library catches a tool's error itself and logs its text, so this comes before it.</summary>
    public static McpRequestHandler<CallToolRequestParams, CallToolResult> InMcpTools(
        McpRequestHandler<CallToolRequestParams, CallToolResult> next) =>
        async (request, cancellationToken) =>
        {
            try
            {
                return await next(request, cancellationToken);
            }
            catch (Exception error) when (IsUnexpected(error, cancellationToken))
            {
                return new CallToolResult
                {
                    IsError = true,
                    Content = [new TextContentBlock { Text = LogInMcp(request.Services!, $"MCP tool {request.Params?.Name}", error) }]
                };
            }
        };

    /// <summary>The same for a resource. Its reply has no place for an error, so it has to be thrown.</summary>
    public static McpRequestHandler<ReadResourceRequestParams, ReadResourceResult> InMcpResources(
        McpRequestHandler<ReadResourceRequestParams, ReadResourceResult> next) =>
        async (request, cancellationToken) =>
        {
            try
            {
                return await next(request, cancellationToken);
            }
            catch (Exception error) when (IsUnexpected(error, cancellationToken))
            {
                // The address can hold what the caller typed, so it is not logged.
                throw new McpProtocolException(
                    LogInMcp(request.Services!, "an MCP resource", error), McpErrorCode.InternalError);
            }
        };

    private static bool IsUnexpected(Exception error, CancellationToken cancellationToken) =>
        error is not McpException && !(error is OperationCanceledException && cancellationToken.IsCancellationRequested);

    /// <returns>The words for the caller. Wrong inputs also end here, so the words name both.</returns>
    private static string LogInMcp(IServiceProvider services, string place, Exception error)
    {
        var logger = services.GetRequiredService<ILogger<UnexpectedErrors>>();
        var reference = Log(logger, place, Guid.NewGuid().ToString("N"), error);
        return $"Kerbscope could not do that. Check the inputs, or try again in a few minutes. Reference: {reference}";
    }

    private static string Log(ILogger logger, HttpContext httpContext, Exception error)
    {
        // The error handler clears the endpoint, and keeps it here.
        var endpoint = httpContext.Features.Get<IExceptionHandlerFeature>()?.Endpoint ?? httpContext.GetEndpoint();
        return Log(logger, endpoint?.DisplayName ?? "no endpoint", httpContext.TraceIdentifier, error);
    }

    /// <returns>The reference that finds this error in the log.</returns>
    private static string Log(ILogger logger, string place, string otherReference, Exception error)
    {
        // A stream that breaks has already sent "200", so without this its trace looks healthy.
        Activity.Current?.SetStatus(ActivityStatusCode.Error);
        var reference = Activity.Current?.TraceId.ToString() ?? otherReference;
        logger.LogError("Unexpected error {TraceId} at {Place}:\n{Errors}", reference, place, Describe(error));
        return reference;
    }

    /// <summary>The type and the place of an error, then of each error inside it.</summary>
    private static string Describe(Exception error)
    {
        var text = new StringBuilder();
        var toDescribe = new Queue<Exception>([error]);
        while (toDescribe.TryDequeue(out var next))
        {
            text.AppendLine(next.GetType().Name).AppendLine(next.StackTrace);
            IEnumerable<Exception> inside = next switch
            {
                AggregateException several => several.InnerExceptions,
                { InnerException: { } one } => [one],
                _ => []
            };
            foreach (var inner in inside)
            {
                toDescribe.Enqueue(inner);
            }
        }

        return text.ToString();
    }
}
