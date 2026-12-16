namespace CMS.API.Models;

/// <summary>MenuItem search DTO. All fields optional; null means "no filter".</summary>
public class MenuItemQuery
{
    /// <summary>Matches MenuItemId, LabelZh, LabelEn or Route (contains).</summary>
    public string? Keyword { get; set; }

    /// <summary>Only items in this MenuGroup.</summary>
    public string? MenuGroupId { get; set; }

    public bool? IsActive { get; set; }
}
