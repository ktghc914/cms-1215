namespace CMS.API.Models;

/// <summary>MenuGroup search DTO. All fields optional; null means "no filter".</summary>
public class MenuGroupQuery
{
    /// <summary>Matches MenuGroupId, LabelZh or LabelEn (contains).</summary>
    public string? Keyword { get; set; }

    public bool? IsActive { get; set; }
}
