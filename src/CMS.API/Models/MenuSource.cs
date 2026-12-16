namespace CMS.API.Models;

/// <summary>
/// The raw menu as stored: every group and item (inactive ones included) plus every MenuItemRole grant.
/// <see cref="Menus.MenuVisibility"/> turns it into one user's menu; nothing is filtered in SQL.
/// </summary>
public class MenuSource
{
    public List<MenuSourceGroup> Groups { get; set; } = [];
    public List<MenuSourceItem> Items { get; set; } = [];
    public List<MenuItemGrant> Grants { get; set; } = [];
}

/// <summary>A dbo.MenuGroup row.</summary>
public class MenuSourceGroup
{
    public string MenuGroupId { get; set; } = "";
    public string LabelZh { get; set; } = "";
    public string LabelEn { get; set; } = "";
    public string? Icon { get; set; }
    public int SortOrder { get; set; }
    public bool IsActive { get; set; }
}

/// <summary>
/// A dbo.MenuItem row's own display columns (no group, no pkid): the MenuGroup detail list, the authorization
/// tree and the menu source all carry these.
/// </summary>
public class MenuItemSummary
{
    public string MenuItemId { get; set; } = "";
    public string LabelZh { get; set; } = "";
    public string LabelEn { get; set; } = "";
    public string Route { get; set; } = "";
    public string? Icon { get; set; }
    public int SortOrder { get; set; }
    public bool IsActive { get; set; }
}

/// <summary>A dbo.MenuItem row.</summary>
public class MenuSourceItem : MenuItemSummary
{
    public string MenuGroupId { get; set; } = "";
}

/// <summary>A dbo.MenuItemRole row: <see cref="RoleId"/> may see <see cref="MenuItemId"/>.</summary>
public class MenuItemGrant
{
    public string RoleId { get; set; } = "";
    public string MenuItemId { get; set; } = "";
}
