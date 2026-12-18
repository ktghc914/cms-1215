using System.Text;
using CMS.API.Repositories;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;

namespace CMS.API.Security;

/// <summary>
/// JWT bearer validation for the tokens issued by POST /api/Auth/login.
/// The signing key is SysConfig 'appConfig' <c>symmetricSecurityKey</c>, read per request (like the login does),
/// so a rotated key takes effect immediately and old tokens stop validating.
/// </summary>
public static class JwtBearerSetup
{
    private const string SigningKeyItem = "CMS.JwtSigningKey";

    public static IServiceCollection AddCmsJwtBearer(this IServiceCollection services)
    {
        services.AddHttpContextAccessor();
        services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer();

        services.AddOptions<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme)
            .Configure<IHttpContextAccessor>((options, accessor) =>
            {
                // Keep the short JWT claim names ("sub", "name", "role") instead of the long ClaimTypes URIs.
                options.MapInboundClaims = false;
                options.TokenValidationParameters = new TokenValidationParameters
                {
                    ValidateIssuer = true,
                    ValidIssuer = JwtTokenService.Issuer,
                    ValidateAudience = true,
                    ValidAudience = JwtTokenService.Audience,
                    ValidateLifetime = true,
                    RequireExpirationTime = true,
                    ClockSkew = TimeSpan.FromMinutes(1),   // the default 5 minutes would extend every token that long
                    RequireSignedTokens = true,
                    ValidateIssuerSigningKey = true,
                    ValidAlgorithms = [SecurityAlgorithms.HmacSha256],
                    NameClaimType = JwtTokenService.UserNameClaim,
                    RoleClaimType = JwtTokenService.RoleClaim,
                    // The key was loaded asynchronously in OnMessageReceived; no key → signature check fails → 401.
                    IssuerSigningKeyResolver = (_, _, _, _) =>
                        accessor.HttpContext?.Items[SigningKeyItem] is SecurityKey key ? [key] : [],
                };
                options.Events = new JwtBearerEvents
                {
                    OnTokenValidated = SessionStateCheck.ValidateAsync,
                    OnMessageReceived = async context =>
                    {
                        // Only read the key when there is a bearer token to check.
                        var header = context.Request.Headers.Authorization.ToString();
                        if (!header.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase)) return;

                        var sysConfig = context.HttpContext.RequestServices.GetRequiredService<ISysConfigRepository>();
                        var key = await sysConfig.GetSymmetricSecurityKeyAsync();
                        if (JwtTokenService.IsUsableKey(key))
                            context.HttpContext.Items[SigningKeyItem] = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(key!));
                    },
                };
            });

        return services;
    }
}
