namespace CMS.API.Models;

/// <summary>Returned by change-password: the user and a full (24 h, with roles) token. Never carries PasswordHash.</summary>
public class ChangePasswordResponse
{
    public string UserId { get; set; } = "";
    public string UserName { get; set; } = "";
    public string AccessToken { get; set; } = "";
}
