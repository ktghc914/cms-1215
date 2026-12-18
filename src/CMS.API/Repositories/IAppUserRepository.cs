using CMS.API.Models;

namespace CMS.API.Repositories;

public interface IAppUserRepository
{
    Task<IEnumerable<AppUser>> GetAllAsync();
    Task<IEnumerable<AppUser>> QueryAsync(AppUserQuery query);
    Task<AppUser?> GetByIdAsync(string userId);
    Task<bool> ExistsAsync(string userId);

    /// <summary>Active users holding <paramref name="roleId"/>, not counting <paramref name="exceptUserId"/>.</summary>
    Task<int> CountActiveInRoleAsync(string roleId, string exceptUserId);

    /// <summary>Inserts the user with the given (server-computed) hash; PasswordUpdatedTime stays NULL.</summary>
    Task<AppUser> CreateAsync(AppUserRequest request, string passwordHash);

    /// <summary>Updates name / active flag / roles; never touches PasswordHash.</summary>
    Task<bool> UpdateAsync(AppUserRequest request);

    /// <summary>Deletes the user's AppUserRole rows and the user in one transaction.</summary>
    Task<bool> DeleteAsync(string userId);
}
