namespace CMS.API.Models;

/// <summary>
/// AppUser response model. PasswordHash is deliberately absent: it never leaves the API.
/// </summary>
public class AppUser
{
    /// <summary>Non-PK IDENTITY surrogate; the key is <see cref="UserId"/>.</summary>
    public int Pkid { get; set; }
    public string UserId { get; set; } = string.Empty;
    public string UserName { get; set; } = string.Empty;
    public bool IsActive { get; set; }

    /// <summary>Read-only; not written by this feature (NULL until a password change).</summary>
    public DateTime? PasswordUpdatedTime { get; set; }

    /// <summary>Subquery count of AppUserRole rows (n-n with AppRole).</summary>
    public int RoleCount { get; set; }

    /// <summary>Roles assigned to this user (populated on single-record reads).</summary>
    public List<AppRoleLookup> Roles { get; set; } = [];
}
