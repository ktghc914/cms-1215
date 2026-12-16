using System.ComponentModel.DataAnnotations;

namespace CMS.API.Models;

/// <summary>
/// POST /api/Auth/reset-password body (Admin only): the AppUser whose password goes back to the
/// SysConfig default. No password or hash is ever accepted or returned.
/// </summary>
public class ResetPasswordRequest
{
    [Required] public string UserId { get; set; } = "";
}
