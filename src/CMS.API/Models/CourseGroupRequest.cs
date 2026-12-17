using System.ComponentModel.DataAnnotations;

namespace CMS.API.Models;

/// <summary>CourseGroup write DTO. Pkid is IDENTITY: ignored on create, used as the key on update.</summary>
public class CourseGroupRequest
{
    public short? Pkid { get; set; }

    [Required, StringLength(100)]
    public string Description { get; set; } = string.Empty;
}
