using CMS.API.Models;

namespace CMS.API.Repositories;

public interface IMenuItemRepository
{
    Task<IEnumerable<MenuItem>> GetAllAsync();
    Task<IEnumerable<MenuItem>> QueryAsync(MenuItemQuery query);
    Task<MenuItem?> GetByIdAsync(string menuItemId);
    Task<bool> ExistsAsync(string menuItemId);

    /// <summary>True when a MenuGroup with this id exists.</summary>
    Task<bool> GroupExistsAsync(string menuGroupId);

    /// <summary>True when an item other than <paramref name="exceptMenuItemId"/> already uses <paramref name="route"/>.</summary>
    Task<bool> RouteInUseAsync(string route, string? exceptMenuItemId);

    Task<MenuItem> CreateAsync(MenuItemRequest request);
    Task<bool> UpdateAsync(MenuItemRequest request);
    Task<bool> DeleteAsync(string menuItemId);
}
