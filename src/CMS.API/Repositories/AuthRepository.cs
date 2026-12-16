using CMS.API.Data;
using CMS.API.Models;
using Dapper;

namespace CMS.API.Repositories;

public class AuthRepository(IDbConnectionFactory db) : IAuthRepository
{
    public async Task<AuthUser?> FindByCredentialsAsync(string userId, string passwordHash)
    {
        using var conn = db.CreateConnection();
        // The first UserId test uses the PK index; the BIN2 test makes the match exact (the DB collation is case-insensitive).
        var user = await conn.QuerySingleOrDefaultAsync<AuthUser>("""
            SELECT UserId, UserName
            FROM dbo.AppUser
            WHERE UserId = @UserId
              AND UserId = @UserId COLLATE Latin1_General_BIN2
              AND IsActive = 1
              AND PasswordHash = @PasswordHash
            """, new { UserId = userId, PasswordHash = passwordHash });
        if (user is null) return null;

        user.RoleIds = (await conn.QueryAsync<string>(
            "SELECT RoleId FROM dbo.AppUserRole WHERE UserId = @UserId ORDER BY RoleId",
            new { user.UserId })).ToList();
        return user;
    }
}
