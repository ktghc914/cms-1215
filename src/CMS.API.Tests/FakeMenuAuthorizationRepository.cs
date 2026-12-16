using CMS.API.Models;
using CMS.API.Repositories;

namespace CMS.API.Tests;

/// <summary>
/// In-memory IMenuAuthorizationRepository over the shared fakes: roles come from <paramref name="roles"/>, the menu
/// and its grants from <paramref name="menus"/> (so a saved grant shows up in GET /api/menu/mine too).
/// </summary>
public class FakeMenuAuthorizationRepository(FakeAppRoleRepository roles, FakeMenuRepository menus)
    : IMenuAuthorizationRepository
{
    public async Task<MenuAuthorization?> GetAsync(string roleId)
    {
        var role = await roles.GetByIdAsync(roleId);
        if (role is null) return null;

        lock (menus.Source)
        {
            return MenuAuthorizationTree.Build(role.RoleId, menus.Source.Groups, menus.Source.Items,
                menus.Source.Grants
                    .Where(g => g.RoleId.Equals(role.RoleId, StringComparison.OrdinalIgnoreCase))
                    .Select(g => g.MenuItemId)
                    .ToList());
        }
    }

    public async Task<bool> ReplaceAsync(string roleId, IReadOnlyCollection<string> menuItemIds)
    {
        var role = await roles.GetByIdAsync(roleId);
        if (role is null) return false;

        lock (menus.Source)
        {
            // MenuItemRole's FK would reject an unknown item; the controller must never send one.
            var unknown = menuItemIds.Where(id => !menus.Source.Items.Any(i => i.MenuItemId == id)).ToList();
            if (unknown.Count > 0)
                throw new InvalidOperationException($"FK_MenuItemRole_MenuItem: {string.Join(",", unknown)}");

            menus.Source.Grants.RemoveAll(g => g.RoleId.Equals(role.RoleId, StringComparison.OrdinalIgnoreCase));
            menus.Grant(role.RoleId, [.. menuItemIds.Distinct()]);
        }
        return true;
    }
}
