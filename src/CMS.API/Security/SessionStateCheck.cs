using CMS.API.Repositories;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.JsonWebTokens;

namespace CMS.API.Security;

/// <summary>
/// Runs after a token's signature and lifetime check out (audit S-05). A token is only as good as the account
/// behind it, so it is refused, and the user has to sign in again, when the account is gone or inactive,
/// when the password was changed or reset after the token was issued, or when the roles changed.
/// Costs one small read per request.
/// </summary>
public static class SessionStateCheck
{
    /// <summary>Tokens are stamped to the second and the password time to the millisecond.</summary>
    public static readonly TimeSpan Tolerance = TimeSpan.FromSeconds(2);

    public static async Task ValidateAsync(TokenValidatedContext context)
    {
        var principal = context.Principal;
        var userId = principal?.FindFirst(JwtTokenService.UserIdClaim)?.Value;
        var reason = userId is null ? "no subject" : await RejectionAsync(context, principal!, userId);
        if (reason is null) return;

        context.HttpContext.RequestServices.GetRequiredService<ILoggerFactory>().CreateLogger("CMS.API.Security.SessionStateCheck")
            .SessionRejected(userId, reason);
        context.Fail("The session is no longer valid.");
    }

    private static async Task<string?> RejectionAsync(TokenValidatedContext context, System.Security.Claims.ClaimsPrincipal principal, string userId)
    {
        var repository = context.HttpContext.RequestServices.GetRequiredService<IAuthRepository>();
        var user = await repository.GetProfileAsync(userId);
        if (user is null) return "account missing or inactive";

        if (user.PasswordUpdatedTime is { } changed && context.SecurityToken is JsonWebToken token)
        {
            var changedUtc = new DateTimeOffset(changed, TimeZoneInfo.Local.GetUtcOffset(changed)).UtcDateTime;
            if (token.IssuedAt + Tolerance < changedUtc) return "password changed after the token was issued";
        }

        // A restricted token (default password) carries no roles by design.
        var restricted = principal.HasClaim(c => c.Type == JwtTokenService.RestrictedTokenClaim);
        if (!restricted)
        {
            var tokenRoles = principal.FindAll(JwtTokenService.RoleClaim).Select(c => c.Value).ToHashSet(StringComparer.Ordinal);
            if (!tokenRoles.SetEquals(user.RoleIds)) return "roles changed";
        }

        return null;
    }
}
