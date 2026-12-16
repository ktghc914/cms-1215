using CMS.API.Models;

namespace CMS.API.Repositories;

/// <summary>Reads and replaces one AppRole's MenuItemRole grants.</summary>
public interface IMenuAuthorizationRepository
{
    /// <summary>The full menu tree plus the role's grants; null when the role doesn't exist.</summary>
    Task<MenuAuthorization?> GetAsync(string roleId);

    /// <summary>
    /// In one transaction: deletes the role's grants, inserts <paramref name="menuItemIds"/> (which must be existing
    /// MenuItemIds) and audits the added / removed items against the AppRole row. False when the role doesn't exist.
    /// </summary>
    Task<bool> ReplaceAsync(string roleId, IReadOnlyCollection<string> menuItemIds);
}
