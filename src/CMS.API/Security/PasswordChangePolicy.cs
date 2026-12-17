using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;

namespace CMS.API.Security;

/// <summary>Marks the one action a restricted (<c>pwd_change</c>) token may call: change-password.</summary>
[AttributeUsage(AttributeTargets.Method)]
public sealed class AllowRestrictedTokenAttribute : Attribute;

/// <summary>Authenticated, and a restricted token only passes on an endpoint marked <see cref="AllowRestrictedTokenAttribute"/>.</summary>
public sealed class FullTokenOrAllowedEndpointRequirement : IAuthorizationRequirement;

public sealed class FullTokenOrAllowedEndpointHandler : AuthorizationHandler<FullTokenOrAllowedEndpointRequirement>
{
    protected override Task HandleRequirementAsync(AuthorizationHandlerContext context, FullTokenOrAllowedEndpointRequirement requirement)
    {
        if (context.User.Identity?.IsAuthenticated != true) return Task.CompletedTask;

        var restricted = context.User.HasClaim(c => c.Type == JwtTokenService.RestrictedTokenClaim);
        var endpoint = (context.Resource as HttpContext)?.GetEndpoint();
        if (!restricted || endpoint?.Metadata.GetMetadata<AllowRestrictedTokenAttribute>() is not null)
            context.Succeed(requirement);
        return Task.CompletedTask;
    }
}
