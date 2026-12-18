namespace CMS.API.Models;

/// <summary>The create response: the new user, plus the one-time password. It is shown once and never stored in clear.</summary>
public class AppUserCreated : AppUser
{
    public string InitialPassword { get; set; } = string.Empty;

    public static AppUserCreated From(AppUser user, string initialPassword) => new()
    {
        Pkid = user.Pkid,
        UserId = user.UserId,
        UserName = user.UserName,
        IsActive = user.IsActive,
        PasswordUpdatedTime = user.PasswordUpdatedTime,
        RoleCount = user.RoleCount,
        Roles = user.Roles,
        InitialPassword = initialPassword,
    };
}
