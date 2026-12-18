namespace CMS.API.Models;

/// <summary>The reset response: the one-time password, shown once to the administrator.</summary>
public class ResetPasswordResult
{
    public string InitialPassword { get; set; } = string.Empty;
}
