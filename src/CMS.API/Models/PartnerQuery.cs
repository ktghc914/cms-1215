namespace CMS.API.Models;

/// <summary>Partner search DTO. All fields optional; null means "no filter".</summary>
public class PartnerQuery
{
    /// <summary>Matches Name, AppKey, NameOnPartnerMenu, NameOnCourseDetailPage or ImageFilename (contains).</summary>
    public string? Keyword { get; set; }
}
