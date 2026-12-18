using CMS.API.Models;
using CMS.API.Repositories;
using CMS.API.Security;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace CMS.API.Controllers;

[ApiController]
[Authorize(Roles = AuthController.AdminRole)] // audit S-01: user management is Admin-only
[Route("api/appUsers")]
public class AppUsersController(IAppUserRepository repository, ISysConfigRepository sysConfig) : ControllerBase
{
    /// <summary>All users, newest (highest pkid) first.</summary>
    [HttpGet]
    public async Task<ActionResult<IEnumerable<AppUser>>> GetAll() =>
        Ok(await repository.GetAllAsync());

    /// <summary>Filtered search.</summary>
    [HttpPost("query")]
    public async Task<ActionResult<IEnumerable<AppUser>>> Query([FromBody] AppUserQuery query) =>
        Ok(await repository.QueryAsync(query));

    /// <summary>Single user by UserId (string PK).</summary>
    [HttpGet("{id}")]
    public async Task<ActionResult<AppUser>> GetById(string id)
    {
        var user = await repository.GetByIdAsync(id);
        return user is null ? NotFound() : Ok(user);
    }

    /// <summary>Create; the password is the system default (SysConfig 'appConfig'.defaultPassword), hashed here.</summary>
    [HttpPost]
    public async Task<ActionResult<AppUser>> Create([FromBody] AppUserRequest request)
    {
        Normalize(request);
        if (await repository.ExistsAsync(request.UserId))
            return Conflict(new ProblemDetails { Title = $"UserId '{request.UserId}' already exists." });

        var defaultPassword = await sysConfig.GetDefaultPasswordAsync();
        if (string.IsNullOrEmpty(defaultPassword))
            return Problem(title: "Default password is not configured.", statusCode: StatusCodes.Status500InternalServerError);

        var created = await repository.CreateAsync(request, PasswordHasher.Sha256Hex(defaultPassword));
        return CreatedAtAction(nameof(GetById), new { id = created.UserId }, created);
    }

    /// <summary>Update; the key (UserId) comes from the body. The password is never changed here.</summary>
    [HttpPut]
    public async Task<IActionResult> Update([FromBody] AppUserRequest request) =>
        await repository.UpdateAsync(Normalize(request)) ? NoContent() : NotFound();

    /// <summary>Delete; the user's AppUserRole rows are removed in the same transaction.</summary>
    [HttpDelete("{id}")]
    public async Task<IActionResult> Delete(string id) =>
        await repository.DeleteAsync(id) ? NoContent() : NotFound();

    private static AppUserRequest Normalize(AppUserRequest request)
    {
        request.UserId = request.UserId.Trim();
        request.UserName = request.UserName.Trim();
        request.RoleIds = request.RoleIds.Where(r => !string.IsNullOrWhiteSpace(r)).Select(r => r.Trim()).ToList();
        return request;
    }
}
