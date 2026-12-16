using CMS.API.Models;
using CMS.API.Repositories;
using CMS.API.Security;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace CMS.API.Controllers;

/// <summary>The only anonymous controller: every other endpoint requires a Bearer token (see Program.cs).</summary>
[ApiController]
[AllowAnonymous]
[Route("api/Auth")]
public class AuthController(IAuthRepository repository, ISysConfigRepository sysConfig, TimeProvider clock) : ControllerBase
{
    /// <summary>
    /// Checks UserId (exact), IsActive = 1 and SHA-256(password); returns the profile with a 24 h JWT.
    /// Any failed check gives the same 401 so the caller can't tell which one failed.
    /// </summary>
    [HttpPost("login")]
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
}
