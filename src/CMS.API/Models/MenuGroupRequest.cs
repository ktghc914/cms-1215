using System.ComponentModel.DataAnnotations;

namespace CMS.API.Models;

/// <summary>MenuGroup write DTO. MenuGroupId is the primary key and cannot change on update.</summary>
public class MenuGroupRequest
{
    public int Pkid { get; set; }

    [Required, StringLength(50)]
    public string MenuGroupId { get; set; } = string.Empty;

    [Required, StringLength(100)]
    public string LabelZh { get; set; } = string.Empty;

    [Required, StringLength(100)]
    public string LabelEn { get; set; } = string.Empty;

    /// <summary>PrimeIcons class string, e.g. <c>pi pi-users</c>.</summary>
    [StringLength(100)]
    public string? Icon { get; set; }

    public int SortOrder { get; set; }

    public bool IsActive { get; set; } = true;
}
