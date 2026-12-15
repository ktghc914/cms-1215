namespace CMS.API.Models;

/// <summary>Slim Certification projection for n-n pickers. Title is nchar: RTRIM'd in SQL.</summary>
public class CertificationLookup
{
    public int Pkid { get; set; }
    public string Title { get; set; } = string.Empty;
}
