namespace CMS.API.Models;

/// <summary>CourseGroup response model.</summary>
public class CourseGroup
{
    public short Pkid { get; set; }
    public string Description { get; set; } = string.Empty;

    /// <summary>Subquery count of Course rows in this group.</summary>
    public int CourseCount { get; set; }

    /// <summary>Subquery count of PartnerCourseGroup rows for this group.</summary>
    public int PartnerCourseGroupCount { get; set; }

    /// <summary>Total child rows; delete is refused while this is above 0.</summary>
    public int InUseCount => CourseCount + PartnerCourseGroupCount;
}
