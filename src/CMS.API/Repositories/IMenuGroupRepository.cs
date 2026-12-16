using CMS.API.Models;

namespace CMS.API.Repositories;

public interface IMenuGroupRepository
{
    Task<IEnumerable<MenuGroup>> GetAllAsync();
    Task<IEnumerable<MenuGroup>> QueryAsync(MenuGroupQuery query);
    Task<MenuGroup?> GetByIdAsync(string menuGroupId);
    Task<bool> ExistsAsync(string menuGroupId);
    Task<MenuGroup> CreateAsync(MenuGroupRequest request);
    Task<bool> UpdateAsync(MenuGroupRequest request);
    /// <summary><see cref="WriteStatus.NotFound"/>, or <see cref="WriteStatus.InUse"/> when an item was added concurrently.</summary>
    Task<WriteStatus> DeleteAsync(string menuGroupId);
}
