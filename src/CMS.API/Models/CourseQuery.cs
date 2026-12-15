namespace CMS.API.Models;

/// <summary>Course search DTO. All fields optional; null means "no filter". Date ranges are inclusive.</summary>
public class CourseQuery
{
    /// <summary>Matches Title, OfficialTitle, CourseId, ProdCourseId or FriendlyUrl (contains).</summary>
    public string? Keyword { get; set; }

    public short? PartnerPkid { get; set; }
    public short? CourseGroupPkid { get; set; }
    public byte? PublishStatusPkid { get; set; }

    /// <summary>Only courses linked to this Certification (CourseInCertification).</summary>
    public int? CertificationPkid { get; set; }

    /// <summary>Only courses linked to this JobCategory (CourseJobCategories).</summary>
    public short? JobCategoryPkid { get; set; }

    public bool? CanRepeat { get; set; }

    public DateOnly? ScheduleOnFrom { get; set; }
    public DateOnly? ScheduleOnTo { get; set; }
    public DateOnly? ScheduleOffFrom { get; set; }
    public DateOnly? ScheduleOffTo { get; set; }
}
