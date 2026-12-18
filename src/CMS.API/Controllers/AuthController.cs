using CMS.API.Models;
using CMS.API.Repositories;
using CMS.API.Security;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace CMS.API.Controllers;

/// <summary>
/// Login (anonymous, like the API-key gated TokenReport POST), the signed-in user's own profile, and the Admin-only password reset.
/// Every other endpoint requires a Bearer token (see Program.cs).
/// </summary>
[ApiController]
[Route("api/Auth")]
public class AuthController(IAuthRepository repository, ISysConfigRepository sysConfig, TimeProvider clock, LoginThrottle throttle, ILogger<AuthController> logger) : ControllerBase
{
    private const int UserNameMaxLength = 200;

    public const string TooManyAttemptsMessage =
        "Too many failed sign-in attempts. Try again later. 登入失敗次數過多，請稍後再試。";

    /// <summary>
    /// Checks UserId (exact), IsActive = 1 and the password hash; returns the profile with a 24 h JWT.
    /// Any failed check gives the same 401 so the caller can't tell which one failed.
    /// </summary>
    [HttpPost("login")]
    [AllowAnonymous]
    [ProducesResponseType<LoginResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<ActionResult<LoginResponse>> Login([FromBody] LoginRequest request)
    {
        var address = HttpContext.Connection.RemoteIpAddress?.ToString();
        if (throttle.RetryAfter(request.UserId, address) is { } wait)
        {
            logger.LoginBlocked(request.UserId, address);
            Response.Headers.RetryAfter = Math.Ceiling(wait.TotalSeconds).ToString(System.Globalization.CultureInfo.InvariantCulture);
            return StatusCode(StatusCodes.Status429TooManyRequests,
                new ProblemDetails { Title = TooManyAttemptsMessage, Status = StatusCodes.Status429TooManyRequests });
        }

        var credential = await repository.FindCredentialAsync(request.UserId);
        var verified = await VerifiedUserAsync(credential, request.Password);
        if (verified is null)
        {
            throttle.RecordFailure(request.UserId, address);
            logger.LoginFailed(request.UserId, address);
            return Unauthorized(new ProblemDetails { Title = "Invalid credentials.", Status = StatusCodes.Status401Unauthorized });
        }

        throttle.RecordSuccess(request.UserId, address);
        var user = verified.User;

        var key = await UsableSigningKeyAsync();
        if (key is null) return SigningKeyMissing();

        var defaultPassword = await ConfiguredDefaultPasswordAsync();
        if (defaultPassword is null) return DefaultPasswordMissing();

        // A one-time password (new account or admin reset) is flagged in the row; the shared system default also still forces a change.
        var mustChange = verified.MustChangePassword || IsDefaultPassword(request.Password, defaultPassword);
        var now = clock.GetUtcNow().UtcDateTime;
        logger.LoginSucceeded(user.UserId, mustChange);

        return Ok(new LoginResponse
        {
            UserId = user.UserId,
            UserName = user.UserName,
            MustChangePassword = mustChange,
            AccessToken = mustChange ? JwtTokenService.CreateRestrictedToken(user, key, now) : JwtTokenService.CreateToken(user, key, now),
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

    /// <summary>
    /// Changes the signed-in user's password (the user is the token's <c>sub</c>). The new password must meet
    /// <see cref="PasswordPolicy"/>; the current password is verified next, then the new one is compared with the default and the confirmation; the
    /// hash + PasswordUpdatedTime are set in one UPDATE. Every failure is a 400 (never 401, which would sign
    /// the UI out) whose <c>title</c> is the bilingual reason, and nothing is changed. No hash is returned.
    /// </summary>
    [HttpPost("change-password")]
    [AllowRestrictedToken]
    [ProducesResponseType<ChangePasswordResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> ChangePassword([FromBody] ChangePasswordRequest request)
    {
        if (CurrentUserId() is not { } userId) return Unauthorized();

        if (!PasswordPolicy.IsComplexEnough(request.NewPassword))
        {
            logger.PasswordChangeRejected(userId, nameof(request.NewPassword));
            return PasswordProblem(nameof(request.NewPassword), PasswordPolicy.ComplexityMessage);
        }

        // Verify the current password before anything that says something about the new one (default / confirm):
        // otherwise any valid token could probe candidate passwords against the default without knowing its own.
        var credential = await repository.FindCredentialAsync(userId);
        var user = (await VerifiedUserAsync(credential, request.CurrentPassword, upgrade: false))?.User;
        if (user is null || credential is null)
        {
            logger.PasswordChangeRejected(userId, nameof(request.CurrentPassword));
            return PasswordProblem(nameof(request.CurrentPassword), CurrentPasswordWrongMessage);
        }

        // Fail closed, like login: without the default password we can't tell whether the new one is the default.
        var defaultPassword = await ConfiguredDefaultPasswordAsync();
        if (defaultPassword is null) return DefaultPasswordMissing();

        if (IsDefaultPassword(request.NewPassword, defaultPassword))
            return PasswordProblem(nameof(request.NewPassword), NewPasswordIsDefaultMessage);

        if (!string.Equals(request.NewPassword, request.ConfirmNewPassword, StringComparison.Ordinal))
            return PasswordProblem(nameof(request.ConfirmNewPassword), ConfirmMismatchMessage);

        // Everything the 200 needs is checked before the UPDATE, so no 500 can follow a successful change.
        var key = await UsableSigningKeyAsync();
        if (key is null) return SigningKeyMissing();
        var changed = await repository.ChangePasswordAsync(
            userId,
            credential.PasswordHash,
            PasswordHasher.Hash(request.NewPassword),
            clock.GetLocalNow().DateTime);   // PasswordUpdatedTime is a local `datetime`, like the rest of the DB

        if (!changed)
        {
            logger.PasswordChangeRejected(userId, nameof(request.CurrentPassword));
            return PasswordProblem(nameof(request.CurrentPassword), CurrentPasswordWrongMessage);
        }

        logger.PasswordChanged(userId);

        // Full token with the user's current roles; this also replaces a restricted token.
        return Ok(new ChangePasswordResponse
        {
            UserId = user.UserId,
            UserName = user.UserName,
            AccessToken = JwtTokenService.CreateToken(user, key, clock.GetUtcNow().UtcDateTime),
        });
    }

    /// <summary>
    /// Admin only: resets another user's password to a new random one-time password, returned once (200) and never
    /// stored in clear. Sets the hash, PasswordUpdatedTime = local now and MustChangePassword, so the user must choose
    /// a new password at next sign-in. 404 when the UserId doesn't exist, 403 for a non-Admin caller. The hash is never returned.
    /// </summary>
    [HttpPost("reset-password")]
    [Authorize(Roles = AdminRole)]
    [ProducesResponseType<ResetPasswordResult>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> ResetPassword([FromBody] ResetPasswordRequest request)
    {
        var initialPassword = PasswordGenerator.Create();
        var reset = await repository.ResetPasswordAsync(
            request.UserId,
            PasswordHasher.Hash(initialPassword),
            clock.GetLocalNow().DateTime);   // local `datetime`, same as change-password

        logger.PasswordReset(CurrentUserId() ?? "-", request.UserId, reset);
        return reset ? Ok(new ResetPasswordResult { InitialPassword = initialPassword }) : NotFound();
    }

    /// <summary>The role (JWT <c>role</c> claim) allowed to reset other users' passwords.</summary>
    public const string AdminRole = "Admin";

    public const string ConfirmMismatchMessage = "新密碼與確認新密碼不一致 (New password and confirmation do not match.)";
    public const string NewPasswordIsDefaultMessage = "新密碼不可與系統預設密碼相同 (New password must not be the system default password.)";
    public const string CurrentPasswordWrongMessage = "目前密碼不正確 (Current password is incorrect.)";

    /// <summary>A 400 with the reason as both the title (for the UI toast) and the field error.</summary>
    private ObjectResult PasswordProblem(string field, string message)
    {
        ModelState.AddModelError(field, message);
        var problem = new ValidationProblemDetails(ModelState)
        {
            Title = message,
            Status = StatusCodes.Status400BadRequest,
        };
        return BadRequest(problem);
    }

    /// <summary>
    /// The user when the password matches the stored hash, otherwise null (an unknown account still spends the same hashing time).
    /// A hash in an older or weaker format is replaced by a current one; that does not end other sessions.
    /// Change-password passes <c>upgrade: false</c>: it writes a new hash itself, against the hash it just read.
    /// </summary>
    private async Task<StoredCredential?> VerifiedUserAsync(StoredCredential? credential, string password, bool upgrade = true)
    {
        if (credential is null)
        {
            PasswordHasher.SpendVerifyTime(password);
            return null;
        }

        if (!PasswordHasher.Verify(password, credential.PasswordHash)) return null;

        if (upgrade && PasswordHasher.NeedsUpgrade(credential.PasswordHash))
            await repository.UpgradePasswordHashAsync(credential.User.UserId, credential.PasswordHash, PasswordHasher.Hash(password));

        return credential;
    }

    /// <summary>The SysConfig default password, or null when missing (callers fail closed with a 500).</summary>
    private async Task<string?> ConfiguredDefaultPasswordAsync()
    {
        var value = await sysConfig.GetDefaultPasswordAsync();
        return string.IsNullOrEmpty(value) ? null : value;
    }

    private static bool IsDefaultPassword(string password, string defaultPassword) =>
        string.Equals(password, defaultPassword, StringComparison.Ordinal);

    /// <summary>The SysConfig signing key, or null when missing / too short for HS256.</summary>
    private async Task<string?> UsableSigningKeyAsync()
    {
        var key = await sysConfig.GetSymmetricSecurityKeyAsync();
        return JwtTokenService.IsUsableKey(key) ? key : null;
    }

    private ObjectResult DefaultPasswordMissing() =>
        Problem(title: "Default password is not configured.", statusCode: StatusCodes.Status500InternalServerError);

    private ObjectResult SigningKeyMissing() =>
        Problem(title: "Token signing key is not configured.", statusCode: StatusCodes.Status500InternalServerError);

    /// <summary>The authenticated UserId from the token's <c>sub</c> claim (claims are not remapped).</summary>
    private string? CurrentUserId()
    {
        var sub = User.FindFirst(JwtTokenService.UserIdClaim)?.Value;
        return string.IsNullOrEmpty(sub) ? null : sub;
    }

    private static ProfileResponse ToProfile(AuthUser user) =>
        new() { UserId = user.UserId, UserName = user.UserName, RoleIds = user.RoleIds };
}
