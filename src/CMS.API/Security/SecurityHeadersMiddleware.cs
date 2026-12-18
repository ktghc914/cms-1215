namespace CMS.API.Security;

/// <summary>
/// Adds the same hardening headers to every response (set in <c>OnStarting</c>, so error responses get them too):
/// no content sniffing, no framing, no referrer, and no caching of API responses. Under <c>/api</c> a CSP that
/// allows nothing is added as well; the development-only Swagger UI keeps its own scripts, so it gets no CSP.
/// </summary>
public sealed class SecurityHeadersMiddleware(RequestDelegate next)
{
    public Task InvokeAsync(HttpContext context)
    {
        context.Response.OnStarting(static state =>
        {
            var http = (HttpContext)state;
            var headers = http.Response.Headers;
            headers["X-Content-Type-Options"] = "nosniff";
            headers["X-Frame-Options"] = "DENY";
            headers["Referrer-Policy"] = "no-referrer";
            if (http.Request.Path.StartsWithSegments("/api"))
            {
                headers["Cache-Control"] = "no-store";
                headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'";
            }
            return Task.CompletedTask;
        }, context);

        return next(context);
    }
}
