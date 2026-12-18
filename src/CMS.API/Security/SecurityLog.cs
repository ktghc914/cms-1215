namespace CMS.API.Security;

/// <summary>
/// Security event log lines (audit S-08). Passwords, hashes, tokens and keys are never passed in here; user ids are
/// caller-supplied text, so <see cref="Clean"/> strips control characters (no forged log lines) and caps the length.
/// Failures log as warnings, successful security changes as information.
/// </summary>
public static class SecurityLog
{
    public static readonly EventId LoginFailedId = new(4001, "LoginFailed");
    public static readonly EventId LoginSucceededId = new(4002, "LoginSucceeded");
    public static readonly EventId PasswordChangedId = new(4003, "PasswordChanged");
    public static readonly EventId PasswordChangeRejectedId = new(4004, "PasswordChangeRejected");
    public static readonly EventId PasswordResetId = new(4005, "PasswordReset");
    public static readonly EventId AccessDeniedId = new(4006, "AccessDenied");
    public static readonly EventId LoginBlockedId = new(4007, "LoginBlocked");
    public static readonly EventId SessionRejectedId = new(4008, "SessionRejected");

    private const int MaxLength = 100;

    public static string Clean(string? value)
    {
        if (string.IsNullOrEmpty(value)) return "-";
        var chars = value.Where(c => !char.IsControl(c)).Take(MaxLength).ToArray();
        return chars.Length == 0 ? "-" : new string(chars);
    }

    public static void LoginFailed(this ILogger logger, string? userId, string? remoteIp) =>
        logger.LogWarning(LoginFailedId, "Login failed for {UserId} from {RemoteIp}", Clean(userId), remoteIp ?? "-");

    public static void LoginSucceeded(this ILogger logger, string userId, bool mustChangePassword) =>
        logger.LogInformation(LoginSucceededId, "Login succeeded for {UserId} (must change password: {MustChange})", Clean(userId), mustChangePassword);

    public static void PasswordChanged(this ILogger logger, string userId) =>
        logger.LogInformation(PasswordChangedId, "Password changed for {UserId}", Clean(userId));

    public static void PasswordChangeRejected(this ILogger logger, string userId, string field) =>
        logger.LogWarning(PasswordChangeRejectedId, "Password change rejected for {UserId} ({Field})", Clean(userId), field);

    public static void PasswordReset(this ILogger logger, string actorId, string targetId, bool found) =>
        logger.LogInformation(PasswordResetId, "Password reset by {ActorId} for {TargetId} (found: {Found})", Clean(actorId), Clean(targetId), found);

    public static void LoginBlocked(this ILogger logger, string? userId, string? remoteIp) =>
        logger.LogWarning(LoginBlockedId, "Login blocked for {UserId} from {RemoteIp}: too many failed attempts", Clean(userId), remoteIp ?? "-");

    public static void SessionRejected(this ILogger logger, string? userId, string reason) =>
        logger.LogWarning(SessionRejectedId, "Session rejected for {UserId}: {Reason}", Clean(userId), reason);

    public static void AccessDenied(this ILogger logger, string? userId, string what) =>
        logger.LogWarning(AccessDeniedId, "Access denied for {UserId} to {Resource}", Clean(userId), Clean(what));
}
