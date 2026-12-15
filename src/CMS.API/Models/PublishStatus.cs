namespace CMS.API.Models;

/// <summary>PublishStatus response model.</summary>
public class PublishStatus
{
    public byte Pkid { get; set; }
    public string Description { get; set; } = string.Empty;
    public bool IsDraft { get; set; }
    public bool IsPublished { get; set; }
    public bool IsDiscontinued { get; set; }

    /// <summary>Subquery count of Course rows using this status.</summary>
    public int CourseCount { get; set; }

    /// <summary>Subquery count of Promotion2 rows using this status.</summary>
    public int Promotion2Count { get; set; }
}
