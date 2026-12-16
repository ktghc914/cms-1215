namespace CMS.API.Models;

/// <summary>GET /api/menu/mine: one visible group of the caller's menu, with its visible items in order.</summary>
public class MyMenuGroup
{
    public string MenuGroupId { get; set; } = "";
    public string LabelZh { get; set; } = "";
    public string LabelEn { get; set; } = "";
    public string? Icon { get; set; }
    public List<MyMenuItem> Items { get; set; } = [];
}

/// <summary>GET /api/menu/mine: one visible item (always a link).</summary>
public class MyMenuItem
{
    public string MenuItemId { get; set; } = "";
    public string LabelZh { get; set; } = "";
    public string LabelEn { get; set; } = "";
    public string? Icon { get; set; }
    public string Route { get; set; } = "";
}
