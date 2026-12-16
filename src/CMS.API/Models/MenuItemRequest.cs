using System.ComponentModel.DataAnnotations;

namespace CMS.API.Models;

/// <summary>MenuItem write DTO. MenuItemId is the primary key and cannot change on update.</summary>
public class MenuItemRequest
{
    public int Pkid { get; set; }

    [Required, StringLength(50)]
    public string MenuItemId { get; set; } = string.Empty;

    [Required, StringLength(50)]
    public string MenuGroupId { get; set; } = string.Empty;

    [Required, StringLength(100)]
    public string LabelZh { get; set; } = string.Empty;

    [Required, StringLength(100)]
    public string LabelEn { get; set; } = string.Empty;

    /// <summary>An app route; must start with '/' (CK_MenuItem_Route) and be unique (UX_MenuItem_Route).</summary>
    [Required, StringLength(200), RegularExpression("^/.*", ErrorMessage = "Route must start with '/'.")]
    public string Route { get; set; } = string.Empty;

    /// <summary>PrimeIcons class, e.g. "pi pi-users".</summary>
    [StringLength(100)]
    public string? Icon { get; set; }

    public int SortOrder { get; set; }

    public bool IsActive { get; set; } = true;
}
