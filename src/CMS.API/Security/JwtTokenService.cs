using System.Security.Claims;
using System.Text;
using CMS.API.Models;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

namespace CMS.API.Security;

/// <summary>Builds the HS256 access token issued by POST /api/Auth/login.</summary>
public static class JwtTokenService
{
    /// <summary>Fixed <c>iss</c> / <c>aud</c> of every token; validation requires them (audit S-06).</summary>
    public const string Issuer = "cms-api";
    public const string Audience = "cms-ui";

    public static readonly TimeSpan Lifetime = TimeSpan.FromHours(24);

    /// <summary>Lifetime of the restricted token issued to users still on the default password.</summary>
    public static readonly TimeSpan RestrictedLifetime = TimeSpan.FromMinutes(15);

    /// <summary>Marks a restricted token; the authorization policy lets it reach change-password only.</summary>
    public const string RestrictedTokenClaim = "pwd_change";

    /// <summary>Claim names used in the token (short JWT names, not the long ClaimTypes URIs).</summary>
    public const string UserIdClaim = JwtRegisteredClaimNames.Sub;
    public const string UserNameClaim = JwtRegisteredClaimNames.Name;
    public const string RoleClaim = "role";

    /// <summary>HS256 needs a key of at least 256 bits.</summary>
    public const int MinKeyBytes = 32;

    /// <summary>True when <paramref name="key"/> is long enough to sign / validate HS256 tokens.</summary>
    public static bool IsUsableKey(string? key) =>
        !string.IsNullOrEmpty(key) && Encoding.UTF8.GetByteCount(key) >= MinKeyBytes;

    public static string CreateToken(AuthUser user, string signingKey, DateTime utcNow) =>
        Build(user, signingKey, utcNow, restricted: false);

    /// <summary>15 min token with no roles and a <c>pwd_change</c> claim.</summary>
    public static string CreateRestrictedToken(AuthUser user, string signingKey, DateTime utcNow) =>
        Build(user, signingKey, utcNow, restricted: true);

    private static string Build(AuthUser user, string signingKey, DateTime utcNow, bool restricted)
    {
        var claims = new List<Claim>
        {
            new(UserIdClaim, user.UserId),
            new(UserNameClaim, user.UserName),
            new(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString()),
        };
        if (restricted) claims.Add(new Claim(RestrictedTokenClaim, "true"));
        else claims.AddRange(user.RoleIds.Select(r => new Claim(RoleClaim, r)));

        var descriptor = new SecurityTokenDescriptor
        {
            Subject = new ClaimsIdentity(claims),
            IssuedAt = utcNow,
            NotBefore = utcNow,
            Expires = utcNow + (restricted ? RestrictedLifetime : Lifetime),
            Issuer = Issuer,
            Audience = Audience,
            SigningCredentials = new SigningCredentials(
                new SymmetricSecurityKey(Encoding.UTF8.GetBytes(signingKey)), SecurityAlgorithms.HmacSha256),
        };
        return new JsonWebTokenHandler().CreateToken(descriptor);
    }
}
