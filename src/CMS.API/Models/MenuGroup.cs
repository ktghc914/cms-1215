namespace CMS.API.Models;

/// <summary>MenuGroup response model. MenuGroupId (string) is the PK; Pkid is the identity used by RowAudit.</summary>
public class MenuGroup
{
    public int Pkid { get; set; }
    public string MenuGroupId { get; set; } = string.Empty;
    public string LabelZh { get; set; } = string.Empty;
    public string LabelEn { get; set; } = string.Empty;
    public string? Icon { get; set; }
    public int SortOrder { get; set; }
    public bool IsActive { get; set; }

    /// <summary>Subquery count of MenuItem rows in this group (active or not).</summary>
    public int ItemCount { get; set; }

    /// <summary>The group's items (populated on single-record reads).</summary>
    public List<MenuGroupItem> Items { get; set; } = [];
}

/// <summary>A MenuItem row as listed on the MenuGroup detail page.</summary>
public class MenuGroupItem
{
    public string MenuItemId { get; set; } = string.Empty;
    public string LabelZh { get; set; } = string.Empty;
    public string LabelEn { get; set; } = string.Empty;
    public string Route { get; set; } = string.Empty;
    public string? Icon { get; set; }
    public int SortOrder { get; set; }
    public bool IsActive { get; set; }
}
