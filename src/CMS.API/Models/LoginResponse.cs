namespace CMS.API.Models;

/// <summary>User profile returned on a successful login. Never carries PasswordHash.</summary>
public class LoginResponse
{
    public string UserId { get; set; } = "";
    public string UserName { get; set; } = "";
    public string AccessToken { get; set; } = "";
}
