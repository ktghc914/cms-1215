using CMS.API.Models;
using CMS.API.Repositories;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace CMS.API.Controllers;

[ApiController]
[Route("api/menuItems")]
[Authorize(Roles = AuthController.AdminRole)]
public class MenuItemsController(IMenuItemRepository repository) : ControllerBase
{
    /// <summary>All items, by group then SortOrder.</summary>
    [HttpGet]
    public async Task<ActionResult<IEnumerable<MenuItem>>> GetAll() =>
        Ok(await repository.GetAllAsync());

    /// <summary>Filtered search (keyword, group, active).</summary>
    [HttpPost("query")]
    public async Task<ActionResult<IEnumerable<MenuItem>>> Query([FromBody] MenuItemQuery query) =>
        Ok(await repository.QueryAsync(query));

    /// <summary>Single item by MenuItemId (string PK), with its grant count and granted roles.</summary>
    [HttpGet("{id}")]
    public async Task<ActionResult<MenuItem>> GetById(string id)
    {
        var item = await repository.GetByIdAsync(id);
        return item is null ? NotFound() : Ok(item);
    }

    [HttpPost]
    public async Task<ActionResult<MenuItem>> Create([FromBody] MenuItemRequest request)
    {
        Normalize(request);
        if (await repository.ExistsAsync(request.MenuItemId))
            return Conflict(new ProblemDetails { Title = $"MenuItemId '{request.MenuItemId}' already exists." });
        if (await ValidateAsync(request, null) is { } problem) return problem;

        var created = await repository.CreateAsync(request);
        return CreatedAtAction(nameof(GetById), new { id = created.MenuItemId }, created);
    }

    /// <summary>Update; the key (MenuItemId) comes from the body and is never changed.</summary>
    [HttpPut]
    public async Task<IActionResult> Update([FromBody] MenuItemRequest request)
    {
        Normalize(request);
        if (!await repository.ExistsAsync(request.MenuItemId)) return NotFound();
        if (await ValidateAsync(request, request.MenuItemId) is { } problem) return problem;

        return await repository.UpdateAsync(request) ? NoContent() : NotFound();
    }

    /// <summary>Delete; 409 while MenuItemRole grants reference it (remove the grants first).</summary>
    [HttpDelete("{id}")]
    public async Task<IActionResult> Delete(string id)
    {
        var item = await repository.GetByIdAsync(id);
        if (item is null) return NotFound();
        if (item.GrantCount > 0)
            return Conflict(new ProblemDetails
            {
                Title = $"選單項目 {item.MenuItemId} 仍有 {item.GrantCount} 筆角色授權，請先移除授權再刪除。",
                Extensions = { ["grantCount"] = item.GrantCount },
            });

        return await repository.DeleteAsync(id) ? NoContent() : NotFound();
    }

    /// <summary>400 for an unknown group, 409 for a route another item already uses; null when valid.</summary>
    private async Task<ActionResult?> ValidateAsync(MenuItemRequest request, string? exceptMenuItemId)
    {
        if (!await repository.GroupExistsAsync(request.MenuGroupId))
        {
            ModelState.AddModelError(nameof(MenuItemRequest.MenuGroupId), $"MenuGroup '{request.MenuGroupId}' does not exist.");
            return ValidationProblem(ModelState);
        }
        if (await repository.RouteInUseAsync(request.Route, exceptMenuItemId))
            return Conflict(new ProblemDetails { Title = $"路徑 {request.Route} 已被其他選單項目使用。" });
        return null;
    }

    /// <summary>Strings are stored trimmed; an empty icon is stored as null.</summary>
    private static void Normalize(MenuItemRequest request)
    {
        request.MenuItemId = request.MenuItemId.Trim();
        request.MenuGroupId = request.MenuGroupId.Trim();
        request.LabelZh = request.LabelZh.Trim();
        request.LabelEn = request.LabelEn.Trim();
        request.Route = request.Route.Trim();
        request.Icon = string.IsNullOrWhiteSpace(request.Icon) ? null : request.Icon.Trim();
    }
}
