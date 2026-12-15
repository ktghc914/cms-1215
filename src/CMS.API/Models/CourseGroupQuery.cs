namespace CMS.API.Models;

/// <summary>CourseGroup search DTO. All fields optional; null means "no filter".</summary>
public class CourseGroupQuery
{
    /// <summary>Matches Description (contains).</summary>
    public string? Keyword { get; set; }
}
