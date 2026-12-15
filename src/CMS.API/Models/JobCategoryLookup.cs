namespace CMS.API.Models;

/// <summary>Slim JobCategory projection for n-n pickers.</summary>
public class JobCategoryLookup
{
    public short Pkid { get; set; }
    public string Description { get; set; } = string.Empty;
}
