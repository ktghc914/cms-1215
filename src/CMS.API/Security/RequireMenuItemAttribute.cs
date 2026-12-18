using CMS.API.Controllers;
using CMS.API.Menus;
using CMS.API.Repositories;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace CMS.API.Security;

/// <summary>
/// Server-side twin of the sidebar grant: the caller must be Admin, or hold a role that is granted the
/// <see cref="MenuItemId"/> menu item (same rule as <see cref="MenuVisibility"/>, so an item the user cannot
/// see in the menu is not callable either). Runs after the global JWT policy, so no token is still 401.
/// A caller without the grant gets 403.
/// </summary>
[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method)]
public sealed class RequireMenuItemAttribute(string menuItemId) : Attribute, IAsyncAuthorizationFilter
{
    public string MenuItemId { get; } = menuItemId;

    public async Task OnAuthorizationAsync(AuthorizationFilterContext context)
    {
        if (!await IsAllowedAsync(context.HttpContext, MenuItemId))
        {
            LogDenied(context.HttpContext, MenuItemId);
            context.Result = Forbidden();
        }
    }

    /// <summary>True for Admin, or when the caller's roles see <paramref name="menuItemId"/> in the menu.</summary>
    public static async Task<bool> IsAllowedAsync(HttpContext http, string menuItemId)
    {
        var roles = http.User.FindAll(JwtTokenService.RoleClaim).Select(c => c.Value).ToList();
        if (roles.Contains(AuthController.AdminRole, StringComparer.Ordinal))
            return true;

        var repository = http.RequestServices.GetRequiredService<IMenuRepository>();
        var visible = MenuVisibility.For(await repository.GetSourceAsync(), roles);
        return visible.Any(g => g.Items.Any(i => string.Equals(i.MenuItemId, menuItemId, StringComparison.Ordinal)));
    }

    /// <summary>Security event log line for a refused request (audit S-08).</summary>
    public static void LogDenied(HttpContext http, string menuItemId) =>
        http.RequestServices.GetRequiredService<ILoggerFactory>().CreateLogger<RequireMenuItemAttribute>()
            .AccessDenied(http.User.FindFirst(JwtTokenService.UserIdClaim)?.Value, menuItemId);

    public static ObjectResult Forbidden() =>
        new(new ProblemDetails { Title = "Forbidden.", Status = StatusCodes.Status403Forbidden })
        { StatusCode = StatusCodes.Status403Forbidden };
}
