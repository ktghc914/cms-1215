using System.ComponentModel.DataAnnotations;

namespace CMS.API.Models;

/// <summary>POST /api/Auth/login body.</summary>
public class LoginRequest
{
    [Required] public string UserId { get; set; } = "";
    [Required] public string Password { get; set; } = "";
}
