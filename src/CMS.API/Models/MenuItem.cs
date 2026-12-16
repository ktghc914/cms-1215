namespace CMS.API.Models;

/// <summary>MenuItem response model. MenuItemId is the PK (string); pkid is a non-PK identity used by RowAudit.</summary>
public class MenuItem
{
    public int Pkid { get; set; }

    // First string property: RowAudit's ActionDesc for insert / delete.
    public string MenuItemId { get; set; } = string.Empty;
    public string MenuGroupId { get; set; } = string.Empty;
    public string LabelZh { get; set; } = string.Empty;
    public string LabelEn { get; set; } = string.Empty;
    public string Route { get; set; } = string.Empty;
    public string? Icon { get; set; }
    public int SortOrder { get; set; }
    public bool IsActive { get; set; } = true;

    /// <summary>The group's labels (join; left empty in audit snapshots).</summary>
    public string? MenuGroupLabelZh { get; set; }
    public string? MenuGroupLabelEn { get; set; }

    /// <summary>Subquery count of MenuItemRole rows.</summary>
    public int GrantCount { get; set; }

    /// <summary>Roles granted this item (populated on single-record reads).</summary>
    public List<AppRoleLookup> Roles { get; set; } = [];
}
