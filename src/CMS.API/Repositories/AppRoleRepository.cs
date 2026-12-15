using System.Data;
using System.Text;
using CMS.API.Data;
using CMS.API.Models;
using Dapper;

namespace CMS.API.Repositories;

public class AppRoleRepository(IDbConnectionFactory db) : IAppRoleRepository
{
    private const string SelectColumns = """
        SELECT r.pkid AS Pkid, r.RoleId, r.RoleName, r.PermissionLevel, r.Description,
               (SELECT COUNT(*) FROM dbo.AppUserRole ur WHERE ur.RoleId = r.RoleId) AS UserCount
        FROM dbo.AppRole r
        """;

    public async Task<IEnumerable<AppRole>> GetAllAsync()
    {
        using var conn = db.CreateConnection();
        return await conn.QueryAsync<AppRole>($"{SelectColumns} ORDER BY r.RoleId");
    }

    public async Task<IEnumerable<AppRole>> QueryAsync(AppRoleQuery query)
    {
        var sql = new StringBuilder(SelectColumns).Append(" WHERE 1 = 1");
        var p = new DynamicParameters();

        if (!string.IsNullOrWhiteSpace(query.Keyword))
        {
            sql.Append(" AND (r.RoleId LIKE @Keyword OR r.RoleName LIKE @Keyword OR r.Description LIKE @Keyword)");
            p.Add("Keyword", $"%{EscapeLike(query.Keyword.Trim())}%");
        }
        if (query.PermissionLevelMin.HasValue)
        {
            sql.Append(" AND r.PermissionLevel >= @PermissionLevelMin");
            p.Add("PermissionLevelMin", query.PermissionLevelMin);
        }
        if (query.PermissionLevelMax.HasValue)
        {
            sql.Append(" AND r.PermissionLevel <= @PermissionLevelMax");
            p.Add("PermissionLevelMax", query.PermissionLevelMax);
        }
        if (!string.IsNullOrWhiteSpace(query.UserId))
        {
            sql.Append(" AND EXISTS (SELECT 1 FROM dbo.AppUserRole ur WHERE ur.RoleId = r.RoleId AND ur.UserId = @UserId)");
            p.Add("UserId", query.UserId);
        }
        sql.Append(" ORDER BY r.RoleId");

        using var conn = db.CreateConnection();
        return await conn.QueryAsync<AppRole>(sql.ToString(), p);
    }

    public async Task<AppRole?> GetByIdAsync(string roleId)
    {
        using var conn = db.CreateConnection();
        conn.Open();
        return await GetByIdAsync(conn, null, roleId);
    }

    public async Task<bool> ExistsAsync(string roleId)
    {
        using var conn = db.CreateConnection();
        return await conn.ExecuteScalarAsync<int>(
            "SELECT COUNT(*) FROM dbo.AppRole WHERE RoleId = @roleId", new { roleId }) > 0;
    }

    public async Task<AppRole> CreateAsync(AppRoleRequest request)
    {
        using var conn = db.CreateConnection();
        conn.Open();
        using var tx = conn.BeginTransaction();

        await conn.ExecuteAsync("""
            INSERT INTO dbo.AppRole (RoleId, RoleName, PermissionLevel, Description)
            VALUES (@RoleId, @RoleName, @PermissionLevel, @Description)
            """, request, tx);
        await ReplaceUsersAsync(conn, tx, request.RoleId, request.UserIds);

        var created = await GetByIdAsync(conn, tx, request.RoleId);
        tx.Commit();
        return created!;
    }

    public async Task<bool> UpdateAsync(AppRoleRequest request)
    {
        using var conn = db.CreateConnection();
        conn.Open();
        using var tx = conn.BeginTransaction();

        var rows = await conn.ExecuteAsync("""
            UPDATE dbo.AppRole
            SET RoleName = @RoleName, PermissionLevel = @PermissionLevel, Description = @Description
            WHERE RoleId = @RoleId
            """, request, tx);
        if (rows == 0)
        {
            tx.Rollback();
            return false;
        }
        await ReplaceUsersAsync(conn, tx, request.RoleId, request.UserIds);
        tx.Commit();
        return true;
    }

    public async Task<bool> DeleteAsync(string roleId)
    {
        using var conn = db.CreateConnection();
        conn.Open();
        using var tx = conn.BeginTransaction();

        await conn.ExecuteAsync("DELETE FROM dbo.AppUserRole WHERE RoleId = @roleId", new { roleId }, tx);
        var rows = await conn.ExecuteAsync("DELETE FROM dbo.AppRole WHERE RoleId = @roleId", new { roleId }, tx);
        tx.Commit();
        return rows > 0;
    }

    private static async Task<AppRole?> GetByIdAsync(IDbConnection conn, IDbTransaction? tx, string roleId)
    {
        var role = await conn.QuerySingleOrDefaultAsync<AppRole>(
            $"{SelectColumns} WHERE r.RoleId = @roleId", new { roleId }, tx);
        if (role is null) return null;

        // n-n read: separate query on the same connection
        role.Users = (await conn.QueryAsync<AppUserLookup>("""
            SELECT u.UserId, u.UserName
            FROM dbo.AppUserRole ur
            JOIN dbo.AppUser u ON u.UserId = ur.UserId
            WHERE ur.RoleId = @roleId
            ORDER BY u.UserName
            """, new { roleId }, tx)).ToList();
        return role;
    }

    // n-n write: delete-then-reinsert
    private static async Task ReplaceUsersAsync(IDbConnection conn, IDbTransaction tx, string roleId, IEnumerable<string> userIds)
    {
        await conn.ExecuteAsync("DELETE FROM dbo.AppUserRole WHERE RoleId = @roleId", new { roleId }, tx);
        var rows = userIds.Where(u => !string.IsNullOrWhiteSpace(u)).Distinct()
            .Select(userId => new { userId, roleId }).ToList();
        if (rows.Count > 0)
        {
            await conn.ExecuteAsync(
                "INSERT INTO dbo.AppUserRole (UserId, RoleId) VALUES (@userId, @roleId)", rows, tx);
        }
    }

    private static string EscapeLike(string value) =>
        value.Replace("[", "[[]").Replace("%", "[%]").Replace("_", "[_]");
}
