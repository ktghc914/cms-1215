using System.ComponentModel.DataAnnotations;

namespace CMS.API.Models;

/// <summary>MenuGroup write DTO. MenuGroupId is the primary key and cannot change on update.</summary>
public class MenuGroupRequest : MenuNodeRequest
{
    [Required, StringLength(50)]
    public string MenuGroupId { get; set; } = string.Empty;

    public override void Normalize()
    {
        base.Normalize();
        MenuGroupId = MenuGroupId.Trim();
    }
}
