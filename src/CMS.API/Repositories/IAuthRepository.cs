using CMS.API.Models;

namespace CMS.API.Repositories;

public interface IAuthRepository
{
    /// <summary>
    /// The active user whose UserId matches exactly (case-sensitive) and whose stored hash equals
    /// <paramref name="passwordHash"/>, with their RoleIds; otherwise null. The hash is compared in SQL
    /// and never read back.
    /// </summary>
    Task<AuthUser?> FindByCredentialsAsync(string userId, string passwordHash);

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
