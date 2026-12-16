namespace CMS.API.Models;

/// <summary>Slim MenuGroup projection for the MenuItem group filter / select.</summary>
public class MenuGroupLookup
{
    public string MenuGroupId { get; set; } = string.Empty;
    public string LabelZh { get; set; } = string.Empty;
    public string LabelEn { get; set; } = string.Empty;
}
