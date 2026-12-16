using CMS.API.Models;
using CMS.API.Repositories;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace CMS.API.Controllers;

[ApiController]
[Route("api/menuItems")]
[Authorize(Roles = AuthController.AdminRole)]
public class MenuItemsController(IMenuItemRepository repository, IMenuGroupRepository groups) : ControllerBase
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
        if (await repository.ExistsAsync(request.MenuItemId)) return DuplicateId(request.MenuItemId);
        if (await ValidateAsync(request, null) is { } problem) return problem;

        var (status, created) = await repository.CreateAsync(request);
        return status == WriteStatus.Done
            ? CreatedAtAction(nameof(GetById), new { id = created!.MenuItemId }, created)
            : Refused(status, request);
    }

    /// <summary>Update; the key (MenuItemId) comes from the body and is never changed. 404 comes from the write itself.</summary>
    [HttpPut]
    public async Task<IActionResult> Update([FromBody] MenuItemRequest request)
    {
        Normalize(request);
        if (await ValidateAsync(request, request.MenuItemId) is { } problem) return problem;

        var status = await repository.UpdateAsync(request);
        return status == WriteStatus.Done ? NoContent() : Refused(status, request);
    }

    /// <summary>
    /// Delete; 409 while MenuItemRole grants reference it (remove the grants first). Deliberate exception to the
    /// pure-junction rule (spec story 39): a menu item's grants are not silently removed with it.
    /// </summary>
    [HttpDelete("{id}")]
    public async Task<IActionResult> Delete(string id)
    {
        var item = await repository.GetByIdAsync(id);
        if (item is null) return NotFound();
        if (item.GrantCount > 0) return StillGranted(item);

        return await repository.DeleteAsync(id) switch
        {
            WriteStatus.Done => NoContent(),
            // A grant was added after the check above: answer with the fresh count.
            WriteStatus.InUse when await repository.GetByIdAsync(id) is { } granted => StillGranted(granted),
            _ => NotFound(),
        };
    }

    /// <summary>400 for an unknown group, 409 for a route another item already uses; null when valid.</summary>
    private async Task<ActionResult?> ValidateAsync(MenuItemRequest request, string? exceptMenuItemId)
    {
        if (!await groups.ExistsAsync(request.MenuGroupId))
        {
            ModelState.AddModelError(nameof(MenuItemRequest.MenuGroupId), $"MenuGroup '{request.MenuGroupId}' does not exist.");
            return ValidationProblem(ModelState);
        }
        if (await repository.RouteInUseAsync(request.Route, exceptMenuItemId)) return DuplicateRoute(request.Route);
        return null;
    }

    /// <summary>Maps a write the database refused to the same responses as the pre-checks.</summary>
    private ActionResult Refused(WriteStatus status, MenuItemRequest request) => status switch
    {
        WriteStatus.DuplicateKey => DuplicateId(request.MenuItemId),
        WriteStatus.DuplicateRoute => DuplicateRoute(request.Route),
        _ => NotFound(),
    };

    private ConflictObjectResult DuplicateId(string menuItemId) =>
        Conflict(new ProblemDetails { Title = $"MenuItemId '{menuItemId}' already exists." });

    private ConflictObjectResult DuplicateRoute(string route) =>
        Conflict(new ProblemDetails { Title = $"路徑 {route} 已被其他選單項目使用。" });

    private ConflictObjectResult StillGranted(MenuItem item) =>
        Conflict(new ProblemDetails
        {
            Title = $"選單項目 {item.MenuItemId} 仍有 {item.GrantCount} 筆角色授權，請先移除授權再刪除。",
            Extensions = { ["grantCount"] = item.GrantCount },
        });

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
