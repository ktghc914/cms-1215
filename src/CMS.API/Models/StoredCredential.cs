namespace CMS.API.Models;

/// <summary>An active user with the stored password hash. Internal to the API: the hash never leaves it.</summary>
public sealed record StoredCredential(AuthUser User, string PasswordHash, bool MustChangePassword = false);
