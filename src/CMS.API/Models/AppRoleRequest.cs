using System.ComponentModel.DataAnnotations;

namespace CMS.API.Models;

/// <summary>AppRole write DTO. RoleId is the primary key and cannot change on update.</summary>
public class AppRoleRequest
{
    public int? Pkid { get; set; }

    [Required, StringLength(200)]
    public string RoleId { get; set; } = string.Empty;

    [Required, StringLength(200)]
    public string RoleName { get; set; } = string.Empty;

    [Range(0, int.MaxValue)]
    public int PermissionLevel { get; set; } = 100;

    [StringLength(400)]
    public string? Description { get; set; }

    /// <summary>n-n AppUserRole: assigned AppUser.UserId values (string FK).</summary>
    public List<string> UserIds { get; set; } = [];
}
