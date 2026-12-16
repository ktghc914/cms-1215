using CMS.API.Models;

namespace CMS.API.Menus;

/// <summary>Pure rules that turn the raw <see cref="MenuSource"/> into one user's menu.</summary>
public static class MenuVisibility
{
    /// <summary>The role that sees every item, grants or not (role names compare case-sensitively, like <c>[Authorize(Roles)]</c>).</summary>
    public const string AdminRole = Controllers.AuthController.AdminRole;

    /// <summary>
    /// The menu a user holding <paramref name="roles"/> sees:
    /// <list type="bullet">
    /// <item>Admin: every item (grants ignored); anyone else: items granted to any of their roles (union).</item>
    /// <item>Inactive items, and every item of an inactive group, are hidden from everyone, Admin included.</item>
    /// <item>Groups that end up empty are left out.</item>
    /// <item>Groups and items are ordered by SortOrder, then Id.</item>
    /// </list>
    /// </summary>
    public static List<MyMenuGroup> For(MenuSource source, IReadOnlyCollection<string> roles)
    {
        var isAdmin = roles.Contains(AdminRole, StringComparer.Ordinal);
        var granted = source.Grants
            .Where(g => roles.Contains(g.RoleId, StringComparer.Ordinal))
            .Select(g => g.MenuItemId)
            .ToHashSet(StringComparer.Ordinal);

        return source.Groups
            .Where(group => group.IsActive)
            .OrderBy(group => group.SortOrder).ThenBy(group => group.MenuGroupId, StringComparer.Ordinal)
            .Select(group => new MyMenuGroup
            {
                MenuGroupId = group.MenuGroupId,
                LabelZh = group.LabelZh,
                LabelEn = group.LabelEn,
                Icon = group.Icon,
                Items = source.Items
                    .Where(i => i.MenuGroupId == group.MenuGroupId && i.IsActive && (isAdmin || granted.Contains(i.MenuItemId)))
                    .OrderBy(i => i.SortOrder).ThenBy(i => i.MenuItemId, StringComparer.Ordinal)
                    .Select(i => new MyMenuItem
                    {
                        MenuItemId = i.MenuItemId, LabelZh = i.LabelZh, LabelEn = i.LabelEn, Icon = i.Icon, Route = i.Route,
                    })
                    .ToList(),
            })
            .Where(g => g.Items.Count > 0)
            .ToList();
    }
}
