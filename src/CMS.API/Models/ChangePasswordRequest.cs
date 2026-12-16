using System.ComponentModel.DataAnnotations;

namespace CMS.API.Models;

/// <summary>
/// POST /api/Auth/change-password body. The UserId comes from the JWT, never from the body.
/// Plain-text passwords travel only over the request; no hash is ever accepted or returned.
/// </summary>
public class ChangePasswordRequest
{
    [Required] public string CurrentPassword { get; set; } = "";
    [Required] public string NewPassword { get; set; } = "";
    [Required] public string ConfirmNewPassword { get; set; } = "";
}
