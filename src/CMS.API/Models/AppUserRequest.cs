using System.ComponentModel.DataAnnotations;

namespace CMS.API.Models;

/// <summary>
/// AppUser write DTO. UserId (e-mail) is the primary key and cannot change on update.
/// There is intentionally no password field: the hash is set server-side on create only.
/// </summary>
public class AppUserRequest
{
    /// <summary>Non-PK IDENTITY; ignored on write.</summary>
    public int? Pkid { get; set; }

    [Required, StringLength(200), EmailAddress]
    public string UserId { get; set; } = string.Empty;

    [Required, StringLength(200)]
    public string UserName { get; set; } = string.Empty;

    public bool IsActive { get; set; } = true;

    /// <summary>n-n AppUserRole: assigned AppRole.RoleId values (string FK).</summary>
    public List<string> RoleIds { get; set; } = [];
}
