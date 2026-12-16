using CMS.API.Data;
using CMS.API.Models;
using Dapper;

namespace CMS.API.Repositories;

/// <summary>Reads the whole menu (dbo.MenuGroup / MenuItem / MenuItemRole) in one round trip, unfiltered.</summary>
public class MenuRepository(IDbConnectionFactory db) : IMenuRepository
{
    public async Task<MenuSource> GetSourceAsync()
    {
        using var conn = db.CreateConnection();
        using var multi = await conn.QueryMultipleAsync("""
            SELECT MenuGroupId, LabelZh, LabelEn, Icon, SortOrder, IsActive FROM dbo.MenuGroup;
            SELECT MenuItemId, MenuGroupId, LabelZh, LabelEn, Route, Icon, SortOrder, IsActive FROM dbo.MenuItem;
            SELECT RoleId, MenuItemId FROM dbo.MenuItemRole;
            """);
        return new MenuSource
        {
            Groups = (await multi.ReadAsync<MenuSourceGroup>()).ToList(),
            Items = (await multi.ReadAsync<MenuSourceItem>()).ToList(),
            Grants = (await multi.ReadAsync<MenuItemGrant>()).ToList(),
        };
    }
}
