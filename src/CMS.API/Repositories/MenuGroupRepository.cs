using System.Data;
using System.Text;
using CMS.API.Auditing;
using CMS.API.Data;
using CMS.API.Models;
using Dapper;
using Microsoft.Data.SqlClient;

namespace CMS.API.Repositories;

public class MenuGroupRepository(IDbConnectionFactory db, IRowAuditWriter audit) : IMenuGroupRepository
{
    private const string TableName = "MenuGroup";

    private const string SelectColumns = """
        SELECT g.pkid AS Pkid, g.MenuGroupId, g.LabelZh, g.LabelEn, g.Icon, g.SortOrder, g.IsActive,
               (SELECT COUNT(*) FROM dbo.MenuItem i WHERE i.MenuGroupId = g.MenuGroupId) AS ItemCount
        FROM dbo.MenuGroup g
        """;

    private const string OrderBy = " ORDER BY g.SortOrder, g.MenuGroupId";

    public async Task<IEnumerable<MenuGroup>> GetAllAsync()
    {
        using var conn = db.CreateConnection();
        return await conn.QueryAsync<MenuGroup>(SelectColumns + OrderBy);
    }

    public async Task<IEnumerable<MenuGroup>> QueryAsync(MenuGroupQuery query)
    {
        var sql = new StringBuilder(SelectColumns).Append(" WHERE 1 = 1");
        var p = new DynamicParameters();

        if (!string.IsNullOrWhiteSpace(query.Keyword))
        {
            sql.Append(" AND (g.MenuGroupId LIKE @Keyword OR g.LabelZh LIKE @Keyword OR g.LabelEn LIKE @Keyword)");
            p.Add("Keyword", $"%{EscapeLike(query.Keyword.Trim())}%");
        }
        if (query.IsActive.HasValue)
        {
            sql.Append(" AND g.IsActive = @IsActive");
            p.Add("IsActive", query.IsActive);
        }
        sql.Append(OrderBy);

        using var conn = db.CreateConnection();
        return await conn.QueryAsync<MenuGroup>(sql.ToString(), p);
    }

    public async Task<MenuGroup?> GetByIdAsync(string menuGroupId)
    {
        using var conn = db.CreateConnection();
        conn.Open();
        return await GetByIdAsync(conn, null, menuGroupId);
    }

    public async Task<bool> ExistsAsync(string menuGroupId)
    {
        using var conn = db.CreateConnection();
        return await conn.ExecuteScalarAsync<int>(
            "SELECT COUNT(*) FROM dbo.MenuGroup WHERE MenuGroupId = @menuGroupId", new { menuGroupId }) > 0;
    }

    public async Task<MenuGroup> CreateAsync(MenuGroupRequest request)
    {
        using var conn = db.CreateConnection();
        conn.Open();
        using var tx = conn.BeginTransaction();

        await conn.ExecuteAsync("""
            INSERT INTO dbo.MenuGroup (MenuGroupId, LabelZh, LabelEn, Icon, SortOrder, IsActive)
            VALUES (@MenuGroupId, @LabelZh, @LabelEn, @Icon, @SortOrder, @IsActive)
            """, request, tx);

        var created = (await GetByIdAsync(conn, tx, request.MenuGroupId))!;
        await audit.LogInsertAsync(TableName, (await SnapshotAsync(conn, tx, request.MenuGroupId))!, tx);

        tx.Commit();
        return created;
    }

    public async Task<bool> UpdateAsync(MenuGroupRequest request)
    {
        using var conn = db.CreateConnection();
        conn.Open();
        using var tx = conn.BeginTransaction();

        var before = await SnapshotAsync(conn, tx, request.MenuGroupId);
        if (before is null) return false;

        // MenuGroupId is the PK: it is the WHERE key and never SET.
        await conn.ExecuteAsync("""
            UPDATE dbo.MenuGroup
            SET LabelZh = @LabelZh, LabelEn = @LabelEn, Icon = @Icon, SortOrder = @SortOrder, IsActive = @IsActive
            WHERE MenuGroupId = @MenuGroupId
            """, request, tx);

        var after = (await SnapshotAsync(conn, tx, request.MenuGroupId))!;
        await audit.LogUpdateAsync(TableName, before, after, tx);

        tx.Commit();
        return true;
    }

    /// <summary>Deletes the group. The controller refuses (409) while it has items; FKs don't cascade.</summary>
    public async Task<WriteStatus> DeleteAsync(string menuGroupId)
    {
        using var conn = db.CreateConnection();
        conn.Open();
        using var tx = conn.BeginTransaction();

        var row = await SnapshotAsync(conn, tx, menuGroupId);
        if (row is null) return WriteStatus.NotFound;

        // An item added since the controller's check makes FK_MenuItem_MenuGroup refuse the delete.
        try
        {
            await conn.ExecuteAsync("DELETE FROM dbo.MenuGroup WHERE MenuGroupId = @menuGroupId", new { menuGroupId }, tx);
        }
        catch (SqlException ex) when (SqlErrors.IsConstraintViolation(ex))
        {
            return WriteStatus.InUse;
        }
        await audit.LogDeleteAsync(TableName, row, tx);

        tx.Commit();
        return WriteStatus.Done;
    }

    private static string EscapeLike(string value) =>
        value.Replace("[", "[[]").Replace("%", "[%]").Replace("_", "[_]");

    /// <summary>
    /// Audit snapshot: the MenuGroup row's own columns only, row-locked (ItemCount / Items stay default,
    /// so they are never reported as changed columns).
    /// </summary>
    private static Task<MenuGroup?> SnapshotAsync(IDbConnection conn, IDbTransaction tx, string menuGroupId) =>
        conn.QuerySingleOrDefaultAsync<MenuGroup>("""
            SELECT pkid AS Pkid, MenuGroupId, LabelZh, LabelEn, Icon, SortOrder, IsActive
            FROM dbo.MenuGroup WITH (UPDLOCK, HOLDLOCK) WHERE MenuGroupId = @menuGroupId
            """, new { menuGroupId }, tx);

    private static async Task<MenuGroup?> GetByIdAsync(IDbConnection conn, IDbTransaction? tx, string menuGroupId)
    {
        var group = await conn.QuerySingleOrDefaultAsync<MenuGroup>(
            $"{SelectColumns} WHERE g.MenuGroupId = @menuGroupId", new { menuGroupId }, tx);
        if (group is null) return null;

        // child list: separate query on the same connection
        group.Items = (await conn.QueryAsync<MenuItemSummary>("""
            SELECT i.MenuItemId, i.LabelZh, i.LabelEn, i.Route, i.Icon, i.SortOrder, i.IsActive
            FROM dbo.MenuItem i
            WHERE i.MenuGroupId = @menuGroupId
            ORDER BY i.SortOrder, i.MenuItemId
            """, new { menuGroupId }, tx)).ToList();
        return group;
    }
}
