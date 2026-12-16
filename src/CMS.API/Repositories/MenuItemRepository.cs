using System.Data;
using System.Text;
using CMS.API.Auditing;
using CMS.API.Data;
using CMS.API.Models;
using Dapper;
using Microsoft.Data.SqlClient;

namespace CMS.API.Repositories;

public class MenuItemRepository(IDbConnectionFactory db, IRowAuditWriter audit) : IMenuItemRepository
{
    private const string TableName = "MenuItem";
    private const string RouteIndex = "UX_MenuItem_Route";

    private const string SelectColumns = """
        SELECT i.pkid AS Pkid, i.MenuItemId, i.MenuGroupId, i.LabelZh, i.LabelEn, i.Route, i.Icon, i.SortOrder, i.IsActive,
               (SELECT COUNT(*) FROM dbo.MenuItemRole mr WHERE mr.MenuItemId = i.MenuItemId) AS GrantCount,
               g.MenuGroupId, g.LabelZh, g.LabelEn
        FROM dbo.MenuItem i
        JOIN dbo.MenuGroup g ON g.MenuGroupId = i.MenuGroupId
        """;

    private const string OrderBy = " ORDER BY g.SortOrder, i.MenuGroupId, i.SortOrder, i.MenuItemId";

    /// <summary>Dapper splits right to left, so this is the nav object's g.MenuGroupId, not i.MenuGroupId.</summary>
    private const string SplitOn = "MenuGroupId";

    public Task<IEnumerable<MenuItem>> GetAllAsync() => QueryAsync(new MenuItemQuery());

    public async Task<IEnumerable<MenuItem>> QueryAsync(MenuItemQuery query)
    {
        var sql = new StringBuilder(SelectColumns).Append(" WHERE 1 = 1");
        var p = new DynamicParameters();

        if (!string.IsNullOrWhiteSpace(query.Keyword))
        {
            sql.Append(" AND (i.MenuItemId LIKE @Keyword OR i.LabelZh LIKE @Keyword OR i.LabelEn LIKE @Keyword OR i.Route LIKE @Keyword)");
            p.Add("Keyword", $"%{EscapeLike(query.Keyword.Trim())}%");
        }
        if (!string.IsNullOrWhiteSpace(query.MenuGroupId))
        {
            sql.Append(" AND i.MenuGroupId = @MenuGroupId");
            p.Add("MenuGroupId", query.MenuGroupId.Trim());
        }
        if (query.IsActive.HasValue)
        {
            sql.Append(" AND i.IsActive = @IsActive");
            p.Add("IsActive", query.IsActive.Value);
        }
        sql.Append(OrderBy);

        using var conn = db.CreateConnection();
        return await QueryItemsAsync(conn, null, sql.ToString(), p);
    }

    public async Task<MenuItem?> GetByIdAsync(string menuItemId)
    {
        using var conn = db.CreateConnection();
        conn.Open();
        return await GetByIdAsync(conn, null, menuItemId);
    }

    public async Task<bool> ExistsAsync(string menuItemId)
    {
        using var conn = db.CreateConnection();
        return await conn.ExecuteScalarAsync<int>(
            "SELECT COUNT(*) FROM dbo.MenuItem WHERE MenuItemId = @menuItemId", new { menuItemId }) > 0;
    }

    public async Task<bool> RouteInUseAsync(string route, string? exceptMenuItemId)
    {
        using var conn = db.CreateConnection();
        return await conn.ExecuteScalarAsync<int>("""
            SELECT COUNT(*) FROM dbo.MenuItem
            WHERE [Route] = @route AND (@exceptMenuItemId IS NULL OR MenuItemId <> @exceptMenuItemId)
            """, new { route, exceptMenuItemId }) > 0;
    }

    public async Task<(WriteStatus Status, MenuItem? Created)> CreateAsync(MenuItemRequest request)
    {
        using var conn = db.CreateConnection();
        conn.Open();
        using var tx = conn.BeginTransaction();

        try
        {
            await conn.ExecuteAsync("""
                INSERT INTO dbo.MenuItem (MenuItemId, MenuGroupId, LabelZh, LabelEn, [Route], Icon, SortOrder, IsActive)
                VALUES (@MenuItemId, @MenuGroupId, @LabelZh, @LabelEn, @Route, @Icon, @SortOrder, @IsActive)
                """, request, tx);
        }
        catch (SqlException ex) when (SqlErrors.IsUniqueViolation(ex))
        {
            return (UniqueViolationStatus(ex), null); // disposing tx rolls back
        }

        var created = (await GetByIdAsync(conn, tx, request.MenuItemId))!;
        await audit.LogInsertAsync(TableName, (await SnapshotAsync(conn, tx, request.MenuItemId))!, tx);

        tx.Commit();
        return (WriteStatus.Done, created);
    }

    public async Task<WriteStatus> UpdateAsync(MenuItemRequest request)
    {
        using var conn = db.CreateConnection();
        conn.Open();
        using var tx = conn.BeginTransaction();

        var before = await SnapshotAsync(conn, tx, request.MenuItemId);
        if (before is null) return WriteStatus.NotFound;

        // MenuItemId is the PK and is never updated.
        try
        {
            await conn.ExecuteAsync("""
                UPDATE dbo.MenuItem
                SET MenuGroupId = @MenuGroupId, LabelZh = @LabelZh, LabelEn = @LabelEn, [Route] = @Route,
                    Icon = @Icon, SortOrder = @SortOrder, IsActive = @IsActive
                WHERE MenuItemId = @MenuItemId
                """, request, tx);
        }
        catch (SqlException ex) when (SqlErrors.IsUniqueViolation(ex))
        {
            return UniqueViolationStatus(ex);
        }

        var after = (await SnapshotAsync(conn, tx, request.MenuItemId))!;
        await audit.LogUpdateAsync(TableName, before, after, tx);

        tx.Commit();
        return WriteStatus.Done;
    }

    public async Task<WriteStatus> DeleteAsync(string menuItemId)
    {
        using var conn = db.CreateConnection();
        conn.Open();
        using var tx = conn.BeginTransaction();

        var row = await SnapshotAsync(conn, tx, menuItemId);
        if (row is null) return WriteStatus.NotFound;

        // The controller refuses (409) while MenuItemRole rows exist; FKs don't cascade, so a grant added since
        // that check makes FK_MenuItemRole_MenuItem refuse the delete.
        try
        {
            await conn.ExecuteAsync("DELETE FROM dbo.MenuItem WHERE MenuItemId = @menuItemId", new { menuItemId }, tx);
        }
        catch (SqlException ex) when (SqlErrors.IsConstraintViolation(ex))
        {
            return WriteStatus.InUse;
        }
        await audit.LogDeleteAsync(TableName, row, tx);

        tx.Commit();
        return WriteStatus.Done;
    }

    /// <summary>UX_MenuItem_Route → route taken; otherwise it is the primary key.</summary>
    private static WriteStatus UniqueViolationStatus(SqlException ex) =>
        ex.Message.Contains(RouteIndex, StringComparison.OrdinalIgnoreCase) ? WriteStatus.DuplicateRoute : WriteStatus.DuplicateKey;

    /// <summary>Audit snapshot: the MenuItem row's own columns only, row-locked (group labels / grants stay empty).</summary>
    private static Task<MenuItem?> SnapshotAsync(IDbConnection conn, IDbTransaction tx, string menuItemId) =>
        conn.QuerySingleOrDefaultAsync<MenuItem>("""
            SELECT pkid AS Pkid, MenuItemId, MenuGroupId, LabelZh, LabelEn, [Route], Icon, SortOrder, IsActive
            FROM dbo.MenuItem WITH (UPDLOCK, HOLDLOCK) WHERE MenuItemId = @menuItemId
            """, new { menuItemId }, tx);

    private static async Task<MenuItem?> GetByIdAsync(IDbConnection conn, IDbTransaction? tx, string menuItemId)
    {
        var item = (await QueryItemsAsync(conn, tx, $"{SelectColumns} WHERE i.MenuItemId = @menuItemId", new { menuItemId }))
            .SingleOrDefault();
        if (item is null) return null;

        item.Roles = (await conn.QueryAsync<AppRoleLookup>("""
            SELECT r.RoleId, r.RoleName
            FROM dbo.MenuItemRole mr
            JOIN dbo.AppRole r ON r.RoleId = mr.RoleId
            WHERE mr.MenuItemId = @menuItemId
            ORDER BY r.RoleName, r.RoleId
            """, new { menuItemId }, tx)).ToList();
        return item;
    }

    /// <summary>Multi-maps the MenuGroup nav object (MenuGroupId is NOT NULL, so it is always set).</summary>
    private static Task<IEnumerable<MenuItem>> QueryItemsAsync(IDbConnection conn, IDbTransaction? tx, string sql, object param) =>
        conn.QueryAsync<MenuItem, MenuGroupLookup, MenuItem>(sql,
            (item, group) =>
            {
                item.MenuGroup = group;
                return item;
            },
            param, tx, splitOn: SplitOn);

    private static string EscapeLike(string value) =>
        value.Replace("[", "[[]").Replace("%", "[%]").Replace("_", "[_]");
}
