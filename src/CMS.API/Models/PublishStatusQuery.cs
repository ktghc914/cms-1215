namespace CMS.API.Models;

/// <summary>PublishStatus search DTO. All fields optional; null means "no filter".</summary>
public class PublishStatusQuery
{
    /// <summary>Matches Description (contains).</summary>
    public string? Keyword { get; set; }

    public bool? IsDraft { get; set; }
    public bool? IsPublished { get; set; }
    public bool? IsDiscontinued { get; set; }
}
