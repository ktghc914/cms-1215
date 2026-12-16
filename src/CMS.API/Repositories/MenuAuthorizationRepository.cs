using CMS.API.Auditing;
using CMS.API.Data;
using CMS.API.Models;
using Dapper;

namespace CMS.API.Repositories;

/// <summary>
/// dbo.MenuItemRole for one AppRole. MenuItemRole is a pure junction (no data columns), so a save is
/// delete-then-reinsert in one transaction, audited as one Update against the AppRole row.
/// </summary>
public class MenuAuthorizationRepository(IDbConnectionFactory db, IRowAuditWriter audit) : IMenuAuthorizationRepository
{
    private const string ParentTable = "AppRole";
    private const string JunctionTable = "MenuItemRole";

    private sealed class RoleKey
    {
        public int Pkid { get; set; }
        public string RoleId { get; set; } = "";
    }

    public async Task<MenuAuthorization?> GetAsync(string roleId)
    {
        using var conn = db.CreateConnection();
        using var multi = await conn.QueryMultipleAsync("""
            SELECT pkid AS Pkid, RoleId FROM dbo.AppRole WHERE RoleId = @roleId;
            SELECT MenuGroupId, LabelZh, LabelEn, Icon, SortOrder, IsActive FROM dbo.MenuGroup;
            SELECT MenuItemId, MenuGroupId, LabelZh, LabelEn, Route, Icon, SortOrder, IsActive FROM dbo.MenuItem;
            SELECT MenuItemId FROM dbo.MenuItemRole WHERE RoleId = @roleId;
            """, new { roleId });

        var role = await multi.ReadSingleOrDefaultAsync<RoleKey>();
        var groups = (await multi.ReadAsync<MenuSourceGroup>()).ToList();
        var items = (await multi.ReadAsync<MenuSourceItem>()).ToList();
        var granted = (await multi.ReadAsync<string>()).ToList();
        return role is null ? null : MenuAuthorizationTree.Build(role.RoleId, groups, items, granted);
    }

    public async Task<bool> ReplaceAsync(string roleId, IReadOnlyCollection<string> menuItemIds)
    {
        using var conn = db.CreateConnection();
        conn.Open();
        using var tx = conn.BeginTransaction();

        var role = await conn.QuerySingleOrDefaultAsync<RoleKey>(
            "SELECT pkid AS Pkid, RoleId FROM dbo.AppRole WITH (UPDLOCK, HOLDLOCK) WHERE RoleId = @roleId",
            new { roleId }, tx);
        if (role is null) return false;

        var before = (await conn.QueryAsync<string>(
            "SELECT MenuItemId FROM dbo.MenuItemRole WHERE RoleId = @RoleId", new { role.RoleId }, tx)).ToList();
        var after = menuItemIds.Distinct(StringComparer.OrdinalIgnoreCase).ToList();

        await conn.ExecuteAsync("DELETE FROM dbo.MenuItemRole WHERE RoleId = @RoleId", new { role.RoleId }, tx);
        if (after.Count > 0)
        {
            await conn.ExecuteAsync(
                "INSERT INTO dbo.MenuItemRole (RoleId, MenuItemId) VALUES (@RoleId, @MenuItemId)",
                after.Select(id => new { role.RoleId, MenuItemId = id }), tx);
        }

        await audit.LogJunctionUpdateAsync(ParentTable, role.Pkid, JunctionTable,
            after.Except(before, StringComparer.OrdinalIgnoreCase),
            before.Except(after, StringComparer.OrdinalIgnoreCase), tx);

        tx.Commit();
        return true;
    }
}

/// <summary>Builds the authorization tree: groups and items by SortOrder then id (ordinal), grants in ordinal order.</summary>
public static class MenuAuthorizationTree
{
    public static MenuAuthorization Build(string roleId, IEnumerable<MenuSourceGroup> groups,
        IEnumerable<MenuSourceItem> items, IEnumerable<string> grantedItemIds)
    {
        var itemList = items.ToList();
        return new MenuAuthorization
        {
            RoleId = roleId,
            Groups = groups
                .OrderBy(g => g.SortOrder).ThenBy(g => g.MenuGroupId, StringComparer.Ordinal)
                .Select(g => new MenuAuthorizationGroup
                {
                    MenuGroupId = g.MenuGroupId, LabelZh = g.LabelZh, LabelEn = g.LabelEn, Icon = g.Icon,
                    SortOrder = g.SortOrder, IsActive = g.IsActive,
                    Items = itemList
                        .Where(i => string.Equals(i.MenuGroupId, g.MenuGroupId, StringComparison.OrdinalIgnoreCase))
                        .OrderBy(i => i.SortOrder).ThenBy(i => i.MenuItemId, StringComparer.Ordinal)
                        .Select(i => new MenuAuthorizationItem
                        {
                            MenuItemId = i.MenuItemId, LabelZh = i.LabelZh, LabelEn = i.LabelEn, Route = i.Route,
                            Icon = i.Icon, SortOrder = i.SortOrder, IsActive = i.IsActive,
                        })
                        .ToList(),
                })
                .ToList(),
            MenuItemIds = grantedItemIds.Distinct(StringComparer.Ordinal).Order(StringComparer.Ordinal).ToList(),
        };
    }
}
