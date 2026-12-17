using System.ComponentModel.DataAnnotations;

namespace CMS.API.Models;

/// <summary>Columns MenuGroup and MenuItem write DTOs share, and the trimming both apply before saving.</summary>
public abstract class MenuNodeRequest
{
    public int? Pkid { get; set; }

    [Required, StringLength(100)]
    public string LabelZh { get; set; } = string.Empty;

    [Required, StringLength(100)]
    public string LabelEn { get; set; } = string.Empty;

    /// <summary>PrimeIcons class string, e.g. <c>pi pi-users</c>.</summary>
    [StringLength(100)]
    public string? Icon { get; set; }

    public int? SortOrder { get; set; }

    public bool IsActive { get; set; } = true;

    /// <summary>Strings are stored trimmed; an empty icon is stored as NULL.</summary>
    public virtual void Normalize()
    {
        SortOrder ??= 0;   // omitted = 0, as before it was nullable (S6964)
        LabelZh = LabelZh.Trim();
        LabelEn = LabelEn.Trim();
        Icon = string.IsNullOrWhiteSpace(Icon) ? null : Icon.Trim();
    }
}
