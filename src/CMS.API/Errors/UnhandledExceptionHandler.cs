using System.Diagnostics;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;

namespace CMS.API.Errors;

/// <summary>
/// Last-resort handler for any exception a controller or repository lets escape (wired up by
/// <c>app.UseExceptionHandler</c> in Program.cs). Logs the full exception server-side and returns one
/// safe 500 ProblemDetails: a generic title and the trace id only — never the message, stack trace,
/// SQL text or connection details. Responses the app returns on purpose (400 / 401 / 403 / 404 / 409,
/// and deliberate <c>Problem(...)</c> 500s) are not exceptions and never reach this handler.
/// </summary>
public sealed class UnhandledExceptionHandler(ILogger<UnhandledExceptionHandler> logger) : IExceptionHandler
{
    /// <summary>The only text an unexpected error ever sends to the client.</summary>
    public const string GenericTitle = "發生未預期的錯誤 An unexpected error occurred.";

    public async ValueTask<bool> TryHandleAsync(HttpContext httpContext, Exception exception, CancellationToken cancellationToken)
    {
        var traceId = Activity.Current?.Id ?? httpContext.TraceIdentifier;

        // Message + stack trace (and inner exceptions) go to the server log only.
        logger.LogError(exception, "Unhandled exception for {Method} {Path} (traceId {TraceId})",
            httpContext.Request.Method, httpContext.Request.Path, traceId);

        var problem = new ProblemDetails
        {
            Status = StatusCodes.Status500InternalServerError,
            Title = GenericTitle,
            Extensions = { ["traceId"] = traceId },
        };

        httpContext.Response.StatusCode = StatusCodes.Status500InternalServerError;
        await httpContext.Response.WriteAsJsonAsync(problem, (System.Text.Json.JsonSerializerOptions?)null,
            "application/problem+json", cancellationToken);
        return true;
    }
}
