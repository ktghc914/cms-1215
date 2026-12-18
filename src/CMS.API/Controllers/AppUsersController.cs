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
    public async Task<IActionResult> Update([FromBody] AppUserRequest request)
    {
        Normalize(request);
        // audit S-16: the last active Admin can't be deactivated or stripped of the Admin role.
        var stillAdmin = request.IsActive && request.RoleIds.Contains(AuthController.AdminRole, StringComparer.Ordinal);
        if (!stillAdmin && await IsLastActiveAdminAsync(request.UserId))
            return Conflict(new ProblemDetails { Title = LastAdminMessage });

        return await repository.UpdateAsync(request) ? NoContent() : NotFound();
    }

    /// <summary>Delete; the user's AppUserRole rows are removed in the same transaction.</summary>
    [HttpDelete("{id}")]
    public async Task<IActionResult> Delete(string id)
    {
        // audit S-16: nobody deletes their own account, and the last active Admin can't be deleted.
        var self = User.FindFirst(JwtTokenService.UserIdClaim)?.Value;
        if (string.Equals(self, id, StringComparison.OrdinalIgnoreCase))
            return Conflict(new ProblemDetails { Title = CannotDeleteSelfMessage });
        if (await IsLastActiveAdminAsync(id))
            return Conflict(new ProblemDetails { Title = LastAdminMessage });

        return await repository.DeleteAsync(id) ? NoContent() : NotFound();
    }

    public const string LastAdminMessage =
        "At least one active Administrator must remain. 必須至少保留一位啟用中的系統管理員。";

    public const string CannotDeleteSelfMessage =
        "You cannot delete your own account. 無法刪除自己的帳號。";

    /// <summary>True when <paramref name="userId"/> is an active Admin and no other active user holds the Admin role.</summary>
    private async Task<bool> IsLastActiveAdminAsync(string userId)
    {
        var user = await repository.GetByIdAsync(userId);
        if (user is null || !user.IsActive || !user.Roles.Any(r => r.RoleId == AuthController.AdminRole))
            return false;
        return await repository.CountActiveInRoleAsync(AuthController.AdminRole, user.UserId) == 0;
    }

    private static AppUserRequest Normalize(AppUserRequest request)
    {
        request.UserId = request.UserId.Trim();
        request.UserName = request.UserName.Trim();
        request.RoleIds = request.RoleIds.Where(r => !string.IsNullOrWhiteSpace(r)).Select(r => r.Trim()).ToList();
        return request;
    }
}
