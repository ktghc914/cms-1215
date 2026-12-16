using System.ComponentModel.DataAnnotations;

namespace CMS.API.Models;

/// <summary>
/// One role's menu authorization: the full menu tree (inactive groups / items included, flagged) plus the ids of
/// the MenuItem rows granted to the role (dbo.MenuItemRole).
/// </summary>
public class MenuAuthorization
{
    public string RoleId { get; set; } = "";
    public List<MenuAuthorizationGroup> Groups { get; set; } = [];

    /// <summary>Granted MenuItemIds, ordinal order.</summary>
    public List<string> MenuItemIds { get; set; } = [];
}

/// <summary>A menu group in the authorization tree, items ordered by SortOrder then MenuItemId.</summary>
public class MenuAuthorizationGroup
{
    public string MenuGroupId { get; set; } = "";
    public string LabelZh { get; set; } = "";
    public string LabelEn { get; set; } = "";
    public string? Icon { get; set; }
    public int SortOrder { get; set; }
    public bool IsActive { get; set; }
    public List<MenuAuthorizationItem> Items { get; set; } = [];
}

/// <summary>A menu item in the authorization tree.</summary>
public class MenuAuthorizationItem
{
    public string MenuItemId { get; set; } = "";
    public string LabelZh { get; set; } = "";
    public string LabelEn { get; set; } = "";
    public string Route { get; set; } = "";
    public string? Icon { get; set; }
    public int SortOrder { get; set; }
    public bool IsActive { get; set; }
}

/// <summary>PUT body: the role's complete new set of granted MenuItemIds.</summary>
public class MenuAuthorizationRequest
{
    [Required]
    public List<string> MenuItemIds { get; set; } = [];
}
