using System.Data;
using System.Text;
using CMS.API.Auditing;
using CMS.API.Data;
using CMS.API.Models;
using Dapper;

namespace CMS.API.Repositories;

public class AppUserRepository(IDbConnectionFactory db, IRowAuditWriter audit) : IAppUserRepository
{
    private const string TableName = "AppUser";

    // PasswordHash is never selected.
    private const string SelectColumns = """
        SELECT u.pkid AS Pkid, u.UserId, u.UserName, u.IsActive, u.PasswordUpdatedTime,
               (SELECT COUNT(*) FROM dbo.AppUserRole ur WHERE ur.UserId = u.UserId) AS RoleCount
        FROM dbo.AppUser u
        """;

    private const string OrderBy = " ORDER BY u.pkid DESC";

    public async Task<IEnumerable<AppUser>> GetAllAsync()
    {
        using var conn = db.CreateConnection();
        return await conn.QueryAsync<AppUser>(SelectColumns + OrderBy);
    }

    public async Task<IEnumerable<AppUser>> QueryAsync(AppUserQuery query)
    {
        var sql = new StringBuilder(SelectColumns).Append(" WHERE 1 = 1");
        var p = new DynamicParameters();

        if (!string.IsNullOrWhiteSpace(query.Keyword))
        {
            sql.Append(" AND (u.UserId LIKE @Keyword OR u.UserName LIKE @Keyword)");
            p.Add("Keyword", $"%{EscapeLike(query.Keyword.Trim())}%");
        }
        if (query.IsActive.HasValue)
        {
            sql.Append(" AND u.IsActive = @IsActive");
            p.Add("IsActive", query.IsActive);
        }
        if (!string.IsNullOrWhiteSpace(query.RoleId))
        {
            sql.Append(" AND EXISTS (SELECT 1 FROM dbo.AppUserRole ur WHERE ur.UserId = u.UserId AND ur.RoleId = @RoleId)");
            p.Add("RoleId", query.RoleId);
        }
        if (query.PasswordUpdatedFrom.HasValue)
        {
            sql.Append(" AND u.PasswordUpdatedTime >= @PasswordUpdatedFrom");
            p.Add("PasswordUpdatedFrom", query.PasswordUpdatedFrom.Value.ToDateTime(TimeOnly.MinValue), DbType.DateTime);
        }
        if (query.PasswordUpdatedTo.HasValue)
        {
            // inclusive end date: anything before the start of the next day
            sql.Append(" AND u.PasswordUpdatedTime < @PasswordUpdatedToExclusive");
            p.Add("PasswordUpdatedToExclusive",
                query.PasswordUpdatedTo.Value.AddDays(1).ToDateTime(TimeOnly.MinValue), DbType.DateTime);
        }
        sql.Append(OrderBy);

        using var conn = db.CreateConnection();
        return await conn.QueryAsync<AppUser>(sql.ToString(), p);
    }

    public async Task<AppUser?> GetByIdAsync(string userId)
    {
        using var conn = db.CreateConnection();
        conn.Open();
        return await GetByIdAsync(conn, null, userId);
    }

    public async Task<bool> ExistsAsync(string userId)
    {
        using var conn = db.CreateConnection();
        return await conn.ExecuteScalarAsync<int>(
            "SELECT COUNT(*) FROM dbo.AppUser WHERE UserId = @userId", new { userId }) > 0;
    }

    public async Task<int> CountActiveInRoleAsync(string roleId, string exceptUserId)
    {
        using var conn = db.CreateConnection();
        return await conn.ExecuteScalarAsync<int>(
            """
            SELECT COUNT(*) FROM dbo.AppUser u
            WHERE u.IsActive = 1 AND u.UserId <> @exceptUserId
              AND EXISTS (SELECT 1 FROM dbo.AppUserRole r WHERE r.UserId = u.UserId AND r.RoleId = @roleId)
            """, new { roleId, exceptUserId });
    }

    public async Task<AppUser> CreateAsync(AppUserRequest request, string passwordHash)
    {
        using var conn = db.CreateConnection();
        conn.Open();
        using var tx = conn.BeginTransaction();

        // PasswordUpdatedTime is left NULL on create.
        await conn.ExecuteAsync("""
            INSERT INTO dbo.AppUser (UserId, UserName, IsActive, PasswordHash, MustChangePassword)
            VALUES (@UserId, @UserName, @IsActive, @PasswordHash, 1)
            """,
            new { request.UserId, request.UserName, request.IsActive, PasswordHash = passwordHash }, tx);
        await ReplaceRolesAsync(conn, tx, request.UserId, request.RoleIds);

        var created = (await GetByIdAsync(conn, tx, request.UserId))!;
        await audit.LogInsertAsync(TableName, created, tx);

        tx.Commit();
        return created;
    }

    public async Task<bool> UpdateAsync(AppUserRequest request)
    {
        using var conn = db.CreateConnection();
        conn.Open();
        using var tx = conn.BeginTransaction();

        var before = await SnapshotAsync(conn, tx, request.UserId);
        if (before is null) return false;

        // PasswordHash / PasswordUpdatedTime are intentionally not updated here.
        await conn.ExecuteAsync("""
            UPDATE dbo.AppUser
            SET UserName = @UserName, IsActive = @IsActive
            WHERE UserId = @UserId
            """, new { request.UserId, request.UserName, request.IsActive }, tx);
        await ReplaceRolesAsync(conn, tx, request.UserId, request.RoleIds);

        var after = (await SnapshotAsync(conn, tx, request.UserId))!;
        await audit.LogUpdateAsync(TableName, before, after, tx);

        tx.Commit();
        return true;
    }

    public async Task<bool> DeleteAsync(string userId)
    {
        using var conn = db.CreateConnection();
        conn.Open();
        using var tx = conn.BeginTransaction();

        var row = await SnapshotAsync(conn, tx, userId);
        if (row is null) return false;

        await conn.ExecuteAsync("DELETE FROM dbo.AppUserRole WHERE UserId = @userId", new { userId }, tx);
        await conn.ExecuteAsync("DELETE FROM dbo.AppUser WHERE UserId = @userId", new { userId }, tx);
        await audit.LogDeleteAsync(TableName, row, tx);

        tx.Commit();
        return true;
    }

    /// <summary>
    /// Audit snapshot: the AppUser row's own columns (never PasswordHash), row-locked. RoleCount / Roles stay
    /// empty, so replacing the n-n roles is not reported as a changed column.
    /// </summary>
    private static Task<AppUser?> SnapshotAsync(IDbConnection conn, IDbTransaction tx, string userId) =>
        conn.QuerySingleOrDefaultAsync<AppUser>("""
            SELECT pkid AS Pkid, UserId, UserName, IsActive, PasswordUpdatedTime
            FROM dbo.AppUser WITH (UPDLOCK, HOLDLOCK) WHERE UserId = @userId
            """, new { userId }, tx);

    private static async Task<AppUser?> GetByIdAsync(IDbConnection conn, IDbTransaction? tx, string userId)
    {
        var user = await conn.QuerySingleOrDefaultAsync<AppUser>(
            $"{SelectColumns} WHERE u.UserId = @userId", new { userId }, tx);
        if (user is null) return null;

        // n-n read: separate query on the same connection
        user.Roles = (await conn.QueryAsync<AppRoleLookup>("""
            SELECT r.RoleId, r.RoleName
            FROM dbo.AppUserRole ur
            JOIN dbo.AppRole r ON r.RoleId = ur.RoleId
            WHERE ur.UserId = @userId
            ORDER BY r.RoleName, r.RoleId
            """, new { userId }, tx)).ToList();
        return user;
    }

    // n-n write: delete-then-reinsert
    private static async Task ReplaceRolesAsync(IDbConnection conn, IDbTransaction tx, string userId, IEnumerable<string> roleIds)
    {
        await conn.ExecuteAsync("DELETE FROM dbo.AppUserRole WHERE UserId = @userId", new { userId }, tx);
        var rows = roleIds.Where(r => !string.IsNullOrWhiteSpace(r))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .Select(roleId => new { userId, roleId }).ToList();
        if (rows.Count > 0)
        {
            await conn.ExecuteAsync(
                "INSERT INTO dbo.AppUserRole (UserId, RoleId) VALUES (@userId, @roleId)", rows, tx);
        }
    }

    private static string EscapeLike(string value) =>
        value.Replace("[", "[[]").Replace("%", "[%]").Replace("_", "[_]");
}
