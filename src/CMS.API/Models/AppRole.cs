namespace CMS.API.Models;

/// <summary>AppRole response model.</summary>
public class AppRole
{
    public int Pkid { get; set; }
    public string RoleId { get; set; } = string.Empty;
    public string RoleName { get; set; } = string.Empty;
    public int PermissionLevel { get; set; }
    public string? Description { get; set; }

    /// <summary>Subquery count of AppUserRole rows (n-n with AppUser).</summary>
    public int UserCount { get; set; }

    /// <summary>Subquery count of MenuItemRole rows (menu items granted to this role).</summary>
    public int MenuItemCount { get; set; }

    /// <summary>Users assigned to this role (populated on single-record reads).</summary>
    public List<AppUserLookup> Users { get; set; } = [];
}
