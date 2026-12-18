using CMS.API.Models;

namespace CMS.API.Repositories;

public interface IAuthRepository
{
    /// <summary>
    /// The active user whose UserId matches exactly (case-sensitive), with their RoleIds and stored hash;
    /// otherwise null. The caller verifies the password against the hash and never returns the hash.
    /// </summary>
    Task<StoredCredential?> FindCredentialAsync(string userId);

    /// <summary>
    /// Replaces the stored hash with <paramref name="newPasswordHash"/> (same password, stronger format) only when it
    /// still equals <paramref name="currentPasswordHash"/>. Does not touch PasswordUpdatedTime, so sessions stay valid.
    /// </summary>
    Task<bool> UpgradePasswordHashAsync(string userId, string currentPasswordHash, string newPasswordHash);

    /// <summary>The user's UserId, UserName and RoleIds (no hash), or null when the UserId doesn't exist.</summary>
    Task<AuthUser?> GetProfileAsync(string userId);

    /// <summary>Sets UserName only; false when the UserId doesn't exist.</summary>
    Task<bool> UpdateUserNameAsync(string userId, string userName);

    /// <summary>
    /// Sets PasswordHash = <paramref name="newPasswordHash"/> and PasswordUpdatedTime = <paramref name="updatedTime"/>
    /// only when the stored hash equals <paramref name="currentPasswordHash"/> (checked in the same UPDATE, so
    /// nothing changes otherwise). False when the current password is wrong or the UserId doesn't exist.
    /// </summary>
    Task<bool> ChangePasswordAsync(string userId, string currentPasswordHash, string newPasswordHash, DateTime updatedTime);

    /// <summary>
    /// Admin reset: sets PasswordHash = <paramref name="newPasswordHash"/> and PasswordUpdatedTime =
    /// <paramref name="updatedTime"/> without checking the current password. False when the UserId doesn't exist.
    /// </summary>
    Task<bool> ResetPasswordAsync(string userId, string newPasswordHash, DateTime updatedTime);
}
