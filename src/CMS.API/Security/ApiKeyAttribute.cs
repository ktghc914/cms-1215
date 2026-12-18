using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace CMS.API.Security;

/// <summary>
/// Shared-secret gate for the anonymous token report endpoint: header <c>X-Api-Key</c> must equal config
/// <c>TokenReport:ApiKey</c> (constant-time compare). Missing / wrong header → 401; no server key → 500.
/// Repeated wrong keys from one address are refused with 429 for a while (<see cref="LoginThrottle"/>, audit S-11).
/// Runs as an authorization filter, so it is evaluated before model binding and validation.
/// </summary>
[AttributeUsage(AttributeTargets.Method)]
public sealed class ApiKeyAttribute : Attribute, IAuthorizationFilter
{
    public const string HeaderName = "X-Api-Key";
    public const string ConfigKey = "TokenReport:ApiKey";
    private const string ThrottleSubject = "token-report-key";

    public void OnAuthorization(AuthorizationFilterContext context)
    {
        var expected = context.HttpContext.RequestServices.GetRequiredService<IConfiguration>()[ConfigKey];
        if (string.IsNullOrEmpty(expected))
        {
            context.Result = new ObjectResult(new ProblemDetails
            {
                Title = "Token report API key is not configured.",
                Status = StatusCodes.Status500InternalServerError,
            }) { StatusCode = StatusCodes.Status500InternalServerError };
            return;
        }

        var address = "key:" + context.HttpContext.Connection.RemoteIpAddress;
        var throttle = context.HttpContext.RequestServices.GetRequiredService<LoginThrottle>();
        if (throttle.RetryAfter(ThrottleSubject, address) is { } wait)
        {
            context.HttpContext.Response.Headers.RetryAfter = Math.Ceiling(wait.TotalSeconds).ToString(System.Globalization.CultureInfo.InvariantCulture);
            context.Result = new ObjectResult(new ProblemDetails
            {
                Title = "Too many invalid API keys.",
                Status = StatusCodes.Status429TooManyRequests,
            }) { StatusCode = StatusCodes.Status429TooManyRequests };
            return;
        }

        var provided = context.HttpContext.Request.Headers[HeaderName].ToString();
        // Hash both sides so FixedTimeEquals sees equal-length inputs and no length leaks.
        var ok = CryptographicOperations.FixedTimeEquals(
            SHA256.HashData(Encoding.UTF8.GetBytes(provided)),
            SHA256.HashData(Encoding.UTF8.GetBytes(expected)));
        if (ok) throttle.RecordSuccess(ThrottleSubject, address);
        else
        {
            throttle.RecordFailure(ThrottleSubject, address);
            // Never log the key values, only that an attempt failed and from where.
            context.HttpContext.RequestServices.GetRequiredService<ILoggerFactory>().CreateLogger<ApiKeyAttribute>()
                .LogWarning("Token report API key rejected ({Reason}) from {RemoteIp}",
                    provided.Length == 0 ? "missing" : "wrong", context.HttpContext.Connection.RemoteIpAddress);
            context.Result = new ObjectResult(new ProblemDetails
            {
                Title = "Invalid API key.",
                Status = StatusCodes.Status401Unauthorized,
            }) { StatusCode = StatusCodes.Status401Unauthorized };
        }
    }
}
