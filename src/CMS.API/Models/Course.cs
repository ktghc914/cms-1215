namespace CMS.API.Models;

/// <summary>
/// Course response model. List / query results carry only the list columns (long text and n-n lists are null);
/// get-by-id fills everything.
/// </summary>
public class Course
{
    public int Pkid { get; set; }
    public int DisplayOrder { get; set; }
    public string CourseId { get; set; } = string.Empty;
    public string ProdCourseId { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public short PartnerPkid { get; set; }
    public short? CourseGroupPkid { get; set; }
    public byte PublishStatusPkid { get; set; }
    public DateOnly ScheduleOn { get; set; }
    public DateOnly ScheduleOff { get; set; }
    public short Hour { get; set; }
    public decimal ListPrice { get; set; }
    public decimal LearningCredit { get; set; }
    public bool CanRepeat { get; set; }

    /// <summary>Subquery count of CourseFAQ rows.</summary>
    public int FaqCount { get; set; }

    /// <summary>Subquery count of CourseRelatedLink rows.</summary>
    public int RelatedLinkCount { get; set; }

    /// <summary>Subquery count of HotCourse rows.</summary>
    public int HotCourseCount { get; set; }

    /// <summary>Total child rows; delete is refused while this is above 0.</summary>
    public int InUseCount => FaqCount + RelatedLinkCount + HotCourseCount;

    // FK nav objects (JOINed)
    public PartnerLookup? Partner { get; set; }
    public CourseGroupLookup? CourseGroup { get; set; }
    public PublishStatusLookup? PublishStatus { get; set; }

    // ---- get-by-id only ----
    public string? OfficialTitle { get; set; }
    public string? FriendlyUrl { get; set; }
    public string? Material { get; set; }
    public string? Objective { get; set; }
    public string? Target { get; set; }
    public string? Prerequisites { get; set; }
    public string? Outline { get; set; }
    public string? TowardCertOrExam { get; set; }
    public string? Note { get; set; }
    public string? OtherInfo { get; set; }

    /// <summary>n-n CourseInCertification (get-by-id only).</summary>
    public List<CertificationLookup>? Certifications { get; set; }

    /// <summary>n-n CourseJobCategories (get-by-id only).</summary>
    public List<JobCategoryLookup>? JobCategories { get; set; }
}
