using CMS.API.Models;
using CMS.API.Repositories;
using CMS.API.Security;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace CMS.API.Controllers;

/// <summary>
/// Login (the only anonymous action in the API) and the signed-in user's own profile.
/// Every other endpoint requires a Bearer token (see Program.cs).
/// </summary>
[ApiController]
[Route("api/Auth")]
public class AuthController(IAuthRepository repository, ISysConfigRepository sysConfig, TimeProvider clock) : ControllerBase
{
    private const int UserNameMaxLength = 200;

    /// <summary>
    /// Checks UserId (exact), IsActive = 1 and SHA-256(password); returns the profile with a 24 h JWT.
    /// Any failed check gives the same 401 so the caller can't tell which one failed.
    /// </summary>
    [HttpPost("login")]
    [AllowAnonymous]
    [ProducesResponseType<LoginResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<LoginResponse>> Login([FromBody] LoginRequest request)
    {
        var user = await repository.FindByCredentialsAsync(request.UserId, PasswordHasher.Sha256Hex(request.Password));
        if (user is null)
            return Unauthorized(new ProblemDetails { Title = "Invalid credentials.", Status = StatusCodes.Status401Unauthorized });

        var key = await sysConfig.GetSymmetricSecurityKeyAsync();
        if (!JwtTokenService.IsUsableKey(key))
            return Problem(title: "Token signing key is not configured.", statusCode: StatusCodes.Status500InternalServerError);

        return Ok(new LoginResponse
        {
            UserId = user.UserId,
            UserName = user.UserName,
            AccessToken = JwtTokenService.CreateToken(user, key!, clock.GetUtcNow().UtcDateTime),
        });
    }

    /// <summary>The signed-in user's UserId, UserName and RoleIds (the user is the token's <c>sub</c>).</summary>
    [HttpGet("profile")]
    [ProducesResponseType<ProfileResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<ProfileResponse>> GetProfile()
    {
        if (CurrentUserId() is not { } userId) return Unauthorized();

        var user = await repository.GetProfileAsync(userId);
        return user is null ? NotFound() : Ok(ToProfile(user));
    }

    /// <summary>
    /// Updates the signed-in user's own UserName (trimmed, required, max 200) and returns the profile.
    /// The UserId is always the token's <c>sub</c>; UserId and roles can't be changed here.
    /// </summary>
    [HttpPut("profile")]
    [ProducesResponseType<ProfileResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<ProfileResponse>> UpdateProfile([FromBody] ProfileUpdateRequest request)
    {
        if (CurrentUserId() is not { } userId) return Unauthorized();

        // [Required] already rejects null / empty / whitespace-only; the length counts after trimming.
        var userName = request.UserName.Trim();
        if (userName.Length > UserNameMaxLength)
        {
            ModelState.AddModelError(nameof(request.UserName), $"UserName must be at most {UserNameMaxLength} characters.");
            return ValidationProblem(ModelState);
        }

        if (!await repository.UpdateUserNameAsync(userId, userName)) return NotFound();

        var user = await repository.GetProfileAsync(userId);
        return user is null ? NotFound() : Ok(ToProfile(user));
    }

    /// <summary>The authenticated UserId from the token's <c>sub</c> claim (claims are not remapped).</summary>
    private string? CurrentUserId()
    {
        var sub = User.FindFirst(JwtTokenService.UserIdClaim)?.Value;
        return string.IsNullOrEmpty(sub) ? null : sub;
    }

    private static ProfileResponse ToProfile(AuthUser user) =>
        new() { UserId = user.UserId, UserName = user.UserName, RoleIds = user.RoleIds };
}
