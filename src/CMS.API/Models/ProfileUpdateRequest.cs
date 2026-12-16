using System.ComponentModel.DataAnnotations;

namespace CMS.API.Models;

/// <summary>
/// PUT /api/Auth/profile body. Only UserName is editable: the UserId comes from the JWT, and any
/// userId / roleIds in the JSON are ignored because this model has no such properties.
/// </summary>
public class ProfileUpdateRequest
{
    /// <summary>Required; whitespace-only counts as empty. Trimmed by the controller, then max 200.</summary>
    [Required] public string UserName { get; set; } = "";
}
