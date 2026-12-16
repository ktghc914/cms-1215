using CMS.API.Models;

namespace CMS.API.Repositories;

public interface IMenuItemRepository
{
    Task<IEnumerable<MenuItem>> GetAllAsync();
    Task<IEnumerable<MenuItem>> QueryAsync(MenuItemQuery query);
    Task<MenuItem?> GetByIdAsync(string menuItemId);
    Task<bool> ExistsAsync(string menuItemId);

    /// <summary>True when an item other than <paramref name="exceptMenuItemId"/> already uses <paramref name="route"/>.</summary>
    Task<bool> RouteInUseAsync(string route, string? exceptMenuItemId);

    /// <summary><see cref="WriteStatus.DuplicateKey"/> / <see cref="WriteStatus.DuplicateRoute"/> when a concurrent insert won.</summary>
    Task<(WriteStatus Status, MenuItem? Created)> CreateAsync(MenuItemRequest request);

    /// <summary><see cref="WriteStatus.NotFound"/>, or <see cref="WriteStatus.DuplicateRoute"/> when a concurrent write took the route.</summary>
    Task<WriteStatus> UpdateAsync(MenuItemRequest request);

    /// <summary><see cref="WriteStatus.NotFound"/>, or <see cref="WriteStatus.InUse"/> when a grant was added concurrently.</summary>
    Task<WriteStatus> DeleteAsync(string menuItemId);
}
