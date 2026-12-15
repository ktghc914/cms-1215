namespace CMS.API.Models;

/// <summary>AppUser search DTO. All fields optional; null means "no filter".</summary>
public class AppUserQuery
{
    /// <summary>Matches UserId or UserName (contains).</summary>
    public string? Keyword { get; set; }

    public bool? IsActive { get; set; }

    /// <summary>Only users assigned to this AppRole.RoleId.</summary>
    public string? RoleId { get; set; }

    /// <summary>PasswordUpdatedTime range, both ends inclusive (whole days).</summary>
    public DateOnly? PasswordUpdatedFrom { get; set; }
    public DateOnly? PasswordUpdatedTo { get; set; }
}
