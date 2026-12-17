using System.ComponentModel.DataAnnotations;

namespace CMS.API.Models;

/// <summary>PublishStatus write DTO. Pkid is a user-entered tinyint PK and cannot change on update.</summary>
public class PublishStatusRequest
{
    /// <summary>1–255; 0 is rejected so a missing value can't silently become key 0.</summary>
    [Range(1, 255)]
    public byte Pkid { get; set; }

    [Required, StringLength(50)]
    public string Description { get; set; } = string.Empty;

    [Required]
    public bool? IsDraft { get; set; }
    [Required]
    public bool? IsPublished { get; set; }
    [Required]
    public bool? IsDiscontinued { get; set; }
}
