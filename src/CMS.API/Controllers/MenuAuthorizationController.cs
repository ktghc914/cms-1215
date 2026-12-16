using CMS.API.Models;
using CMS.API.Repositories;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace CMS.API.Controllers;

/// <summary>選單權限: which menu items each AppRole may see. Admin sees everything, so it can't be edited here.</summary>
[ApiController]
[Route("api/menuAuthorization")]
[Authorize(Roles = AuthController.AdminRole)]
public class MenuAuthorizationController(IMenuAuthorizationRepository repository) : ControllerBase
{
    /// <summary>The full menu tree (inactive entries included) plus the role's granted item ids.</summary>
    [HttpGet("{roleId}")]
    public async Task<ActionResult<MenuAuthorization>> Get(string roleId)
    {
        if (IsAdmin(roleId)) return AdminRejected();

        var auth = await repository.GetAsync(roleId);
        return auth is null ? NotFound() : Ok(auth);
    }

    /// <summary>Replaces the role's whole grant set.</summary>
    [HttpPut("{roleId}")]
    public async Task<IActionResult> Put(string roleId, [FromBody] MenuAuthorizationRequest request)
    {
        if (IsAdmin(roleId)) return AdminRejected();

        var auth = await repository.GetAsync(roleId);
        if (auth is null) return NotFound();

        var itemIds = auth.ResolveItemIds(request.MenuItemIds, out var unknown);
        if (unknown.Count > 0)
        {
            ModelState.AddModelError(nameof(MenuAuthorizationRequest.MenuItemIds),
                $"Unknown menu item(s): {string.Join(", ", unknown)}.");
            return ValidationProblem();
        }

        return await repository.ReplaceAsync(auth.RoleId, itemIds) ? NoContent() : NotFound();
    }

    private static bool IsAdmin(string roleId) =>
        string.Equals(roleId?.Trim(), AuthController.AdminRole, StringComparison.OrdinalIgnoreCase);

    private BadRequestObjectResult AdminRejected() =>
        BadRequest(new ProblemDetails
        {
            Status = StatusCodes.Status400BadRequest,
            Title = $"{AuthController.AdminRole} 可看到所有選單，無須設定權限。",
        });
}
