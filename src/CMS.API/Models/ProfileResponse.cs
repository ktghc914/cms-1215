namespace CMS.API.Models;

/// <summary>GET / PUT /api/Auth/profile response: the signed-in user's own profile. Never carries PasswordHash.</summary>
public class ProfileResponse
{
    public string UserId { get; set; } = "";
    public string UserName { get; set; } = "";
    public List<string> RoleIds { get; set; } = [];
}
