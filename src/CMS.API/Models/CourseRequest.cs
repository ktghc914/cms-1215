using System.ComponentModel.DataAnnotations;

namespace CMS.API.Models;

/// <summary>Course write DTO. Pkid is IDENTITY: ignored on create, used as the key on update.</summary>
public class CourseRequest : IValidatableObject
{
    public int? Pkid { get; set; }

    [Required, StringLength(200)]
    public string Title { get; set; } = string.Empty;

    [StringLength(300)]
    public string? OfficialTitle { get; set; }

    [Required, StringLength(50)]
    public string CourseId { get; set; } = string.Empty;

    [Required, StringLength(50)]
    public string ProdCourseId { get; set; } = string.Empty;

    [Required, StringLength(100)]
    public string FriendlyUrl { get; set; } = string.Empty;

    public int? DisplayOrder { get; set; }

    [Range(1, short.MaxValue)]
    public short PartnerPkid { get; set; }

    public short? CourseGroupPkid { get; set; }

    [Range(1, byte.MaxValue)]
    public byte PublishStatusPkid { get; set; }

    /// <summary>SQL date, exchanged as 'yyyy-MM-dd'. Nullable only so a missing value is a 400.</summary>
    [Required]
    public DateOnly? ScheduleOn { get; set; }

    [Required]
    public DateOnly? ScheduleOff { get; set; }

    [Range(0, short.MaxValue)]
    public short Hour { get; set; }

    /// <summary>decimal(9,0).</summary>
    [Range(typeof(decimal), "0", "999999999", ParseLimitsInInvariantCulture = true, ConvertValueInInvariantCulture = true)]
    public decimal ListPrice { get; set; }

    /// <summary>decimal(9,1).</summary>
    [Range(typeof(decimal), "0", "99999999.9", ParseLimitsInInvariantCulture = true, ConvertValueInInvariantCulture = true)]
    public decimal LearningCredit { get; set; }

    public bool? CanRepeat { get; set; }

    [StringLength(500)]
    public string? Material { get; set; }

    [StringLength(4000)]
    public string? Objective { get; set; }

    [StringLength(500)]
    public string? Target { get; set; }

    [StringLength(4000)]
    public string? Prerequisites { get; set; }

    /// <summary>nvarchar(max).</summary>
    public string? Outline { get; set; }

    /// <summary>nvarchar(max).</summary>
    public string? TowardCertOrExam { get; set; }

    [StringLength(4000)]
    public string? Note { get; set; }

    [StringLength(4000)]
    public string? OtherInfo { get; set; }

    /// <summary>n-n CourseInCertification: Certification.pkid values.</summary>
    public List<int> CertificationPkids { get; set; } = [];

    /// <summary>n-n CourseJobCategories: JobCategory.pkid values.</summary>
    public List<short> JobCategoryPkids { get; set; } = [];

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (ScheduleOn is { } on && ScheduleOff is { } off && off < on)
            yield return new ValidationResult("下架日期不可早於上架日期。", [nameof(ScheduleOff)]);
        if (decimal.Truncate(ListPrice) != ListPrice)
            yield return new ValidationResult("定價須為整數。", [nameof(ListPrice)]);
        if (decimal.Round(LearningCredit, 1) != LearningCredit)
            yield return new ValidationResult("點數最多一位小數。", [nameof(LearningCredit)]);
    }
}
