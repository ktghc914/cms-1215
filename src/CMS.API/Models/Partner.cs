namespace CMS.API.Models;

/// <summary>Partner response model.</summary>
public class Partner
{
    public short Pkid { get; set; }
    public string Name { get; set; } = string.Empty;
    public string AppKey { get; set; } = string.Empty;
    public string NameOnPartnerMenu { get; set; } = string.Empty;
    public string NameOnCourseDetailPage { get; set; } = string.Empty;
    public int DisplayOrder { get; set; }
    public string? ImageFilename { get; set; }

    /// <summary>Subquery count of Course rows for this partner.</summary>
    public int CourseCount { get; set; }

    /// <summary>Subquery count of Certification rows for this partner.</summary>
    public int CertificationCount { get; set; }

    /// <summary>Subquery count of PartnerCourseGroup rows for this partner.</summary>
    public int PartnerCourseGroupCount { get; set; }

    /// <summary>Subquery count of Promotion2 rows whose RelatedPartner_pkid is this partner.</summary>
    public int Promotion2Count { get; set; }

    /// <summary>Total child rows; delete is refused while this is above 0.</summary>
    public int InUseCount => CourseCount + CertificationCount + PartnerCourseGroupCount + Promotion2Count;
}
