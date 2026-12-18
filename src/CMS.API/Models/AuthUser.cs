namespace CMS.API.Models;

/// <summary>An authenticated user and their RoleIds (internal; not returned as-is).</summary>
public class AuthUser
{
    public string UserId { get; set; } = "";
    public string UserName { get; set; } = "";
    public List<string> RoleIds { get; set; } = [];

    /// <summary>Local time of the last password change or reset; null when never changed. Only read for session checks.</summary>
    public DateTime? PasswordUpdatedTime { get; set; }
}
