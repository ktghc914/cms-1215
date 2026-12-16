using CMS.API.Models;
using CMS.API.Repositories;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace CMS.API.Controllers;

[ApiController]
[Authorize(Roles = AuthController.AdminRole)]
[Route("api/menuGroups")]
public class MenuGroupsController(IMenuGroupRepository repository) : ControllerBase
{
    /// <summary>All groups, by SortOrder then MenuGroupId.</summary>
    [HttpGet]
    public async Task<ActionResult<IEnumerable<MenuGroup>>> GetAll() =>
        Ok(await repository.GetAllAsync());

    /// <summary>Filtered search.</summary>
    [HttpPost("query")]
    public async Task<ActionResult<IEnumerable<MenuGroup>>> Query([FromBody] MenuGroupQuery query) =>
        Ok(await repository.QueryAsync(query));

    /// <summary>Single group by MenuGroupId (string PK), with its items.</summary>
    [HttpGet("{id}")]
    public async Task<ActionResult<MenuGroup>> GetById(string id)
    {
        var group = await repository.GetByIdAsync(id);
        return group is null ? NotFound() : Ok(group);
    }

    [HttpPost]
    public async Task<ActionResult<MenuGroup>> Create([FromBody] MenuGroupRequest request)
    {
        Normalize(request);
        if (await repository.ExistsAsync(request.MenuGroupId))
            return Conflict(new ProblemDetails { Title = $"MenuGroupId '{request.MenuGroupId}' already exists." });

        var created = await repository.CreateAsync(request);
        return CreatedAtAction(nameof(GetById), new { id = created.MenuGroupId }, created);
    }

    /// <summary>Update; the key (MenuGroupId) comes from the body and is never changed.</summary>
    [HttpPut]
    public async Task<IActionResult> Update([FromBody] MenuGroupRequest request)
    {
        Normalize(request);
        return await repository.UpdateAsync(request) ? NoContent() : NotFound();
    }

    /// <summary>Delete; 409 while any MenuItem (active or not) belongs to the group.</summary>
    [HttpDelete("{id}")]
    public async Task<IActionResult> Delete(string id)
    {
        var group = await repository.GetByIdAsync(id);
        if (group is null) return NotFound();
        if (group.ItemCount > 0) return InUse(group);

        return await repository.DeleteAsync(id) switch
        {
            WriteStatus.Done => NoContent(),
            // An item was added after the check above: answer with the fresh count.
            WriteStatus.InUse when await repository.GetByIdAsync(id) is { } used => InUse(used),
            _ => NotFound(),
        };
    }

    private ConflictObjectResult InUse(MenuGroup group) =>
        Conflict(new ProblemDetails
        {
            Title = $"選單群組 {group.MenuGroupId} 使用中（選單項目 {group.ItemCount} 筆），無法刪除；可改為停用。",
            Extensions = { ["itemCount"] = group.ItemCount },
        });

    /// <summary>Strings are stored trimmed; an empty icon is stored as NULL.</summary>
    private static void Normalize(MenuGroupRequest request)
    {
        request.MenuGroupId = request.MenuGroupId.Trim();
        request.LabelZh = request.LabelZh.Trim();
        request.LabelEn = request.LabelEn.Trim();
        request.Icon = string.IsNullOrWhiteSpace(request.Icon) ? null : request.Icon.Trim();
    }
}
