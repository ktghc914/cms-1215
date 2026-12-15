namespace CMS.API.Models;

/// <summary>Slim AppUser projection for lookups and nav objects.</summary>
public class AppUserLookup
{
    public string UserId { get; set; } = string.Empty;
    public string UserName { get; set; } = string.Empty;
}
