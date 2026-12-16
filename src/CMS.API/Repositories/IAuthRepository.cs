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
}
