namespace CMS.API.Models;

/// <summary>AppRole search DTO. All fields optional; null means "no filter".</summary>
public class AppRoleQuery
{
    /// <summary>Matches RoleId, RoleName or Description (contains).</summary>
    public string? Keyword { get; set; }

    public int? PermissionLevelMin { get; set; }
    public int? PermissionLevelMax { get; set; }

    /// <summary>Only roles assigned to this AppUser.UserId.</summary>
    public string? UserId { get; set; }
}
