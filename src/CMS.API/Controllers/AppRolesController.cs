using CMS.API.Models;
using CMS.API.Repositories;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace CMS.API.Controllers;

[ApiController]
[Authorize(Roles = AuthController.AdminRole)] // audit S-01: role management is Admin-only
[Route("api/appRoles")]
public class AppRolesController(IAppRoleRepository repository) : ControllerBase
{
    /// <summary>All roles.</summary>
    [HttpGet]
    public async Task<ActionResult<IEnumerable<AppRole>>> GetAll() =>
        Ok(await repository.GetAllAsync());

    /// <summary>Filtered search.</summary>
    [HttpPost("query")]
    public async Task<ActionResult<IEnumerable<AppRole>>> Query([FromBody] AppRoleQuery query) =>
        Ok(await repository.QueryAsync(query));

    /// <summary>Single role by RoleId (string PK).</summary>
    [HttpGet("{id}")]
    public async Task<ActionResult<AppRole>> GetById(string id)
    {
        var role = await repository.GetByIdAsync(id);
        return role is null ? NotFound() : Ok(role);
    }

    [HttpPost]
    public async Task<ActionResult<AppRole>> Create([FromBody] AppRoleRequest request)
    {
        if (await repository.ExistsAsync(request.RoleId))
            return Conflict(new ProblemDetails { Title = $"RoleId '{request.RoleId}' already exists." });

        var created = await repository.CreateAsync(request);
        return CreatedAtAction(nameof(GetById), new { id = created.RoleId }, created);
    }

    /// <summary>Update; the key (RoleId) comes from the body.</summary>
    [HttpPut]
    public async Task<IActionResult> Update([FromBody] AppRoleRequest request) =>
        await repository.UpdateAsync(request) ? NoContent() : NotFound();

    [HttpDelete("{id}")]
    public async Task<IActionResult> Delete(string id) =>
        await repository.DeleteAsync(id) ? NoContent() : NotFound();
}
