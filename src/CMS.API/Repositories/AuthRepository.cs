using System.Data;
using CMS.API.Data;
using CMS.API.Models;
using Dapper;

namespace CMS.API.Repositories;

public class AuthRepository(IDbConnectionFactory db) : IAuthRepository
{
    private sealed class CredentialRow
    {
        public string UserId { get; set; } = "";
        public string UserName { get; set; } = "";
        public string PasswordHash { get; set; } = "";
        public bool MustChangePassword { get; set; }
    }

    public async Task<StoredCredential?> FindCredentialAsync(string userId)
    {
        using var conn = db.CreateConnection();
        // The first UserId test uses the PK index; the BIN2 test makes the match exact (the DB collation is case-insensitive).
        var row = await conn.QuerySingleOrDefaultAsync<CredentialRow>("""
            SELECT UserId, UserName, PasswordHash, MustChangePassword
            FROM dbo.AppUser
            WHERE UserId = @UserId
              AND UserId = @UserId COLLATE Latin1_General_BIN2
              AND IsActive = 1
            """, new { UserId = userId });
        if (row is null) return null;

        var user = new AuthUser { UserId = row.UserId, UserName = row.UserName };
        user.RoleIds = await GetRoleIdsAsync(conn, user.UserId);
        return new StoredCredential(user, row.PasswordHash, row.MustChangePassword);
    }

    public async Task<bool> UpgradePasswordHashAsync(string userId, string currentPasswordHash, string newPasswordHash)
    {
        using var conn = db.CreateConnection();
        var rows = await conn.ExecuteAsync("""
            UPDATE dbo.AppUser
            SET PasswordHash = @NewPasswordHash
            WHERE UserId = @UserId
              AND PasswordHash = @CurrentPasswordHash
            """, new { UserId = userId, CurrentPasswordHash = currentPasswordHash, NewPasswordHash = newPasswordHash });
        return rows > 0;
    }

    public async Task<AuthUser?> GetProfileAsync(string userId)
    {
        using var conn = db.CreateConnection();
        // userId comes from the token's sub claim, which is the exact UserId issued at login.
        // Only an active user has a profile, like login.
        var user = await conn.QuerySingleOrDefaultAsync<AuthUser>("""
            SELECT UserId, UserName, PasswordUpdatedTime
            FROM dbo.AppUser
            WHERE UserId = @UserId
              AND UserId = @UserId COLLATE Latin1_General_BIN2
              AND IsActive = 1
            """, new { UserId = userId });
        if (user is null) return null;

        user.RoleIds = await GetRoleIdsAsync(conn, user.UserId);
        return user;
    }

    public async Task<bool> UpdateUserNameAsync(string userId, string userName)
    {
        using var conn = db.CreateConnection();
        // UserName only: never the key, IsActive, PasswordHash or roles.
        var rows = await conn.ExecuteAsync("""
            UPDATE dbo.AppUser
            SET UserName = @UserName
            WHERE UserId = @UserId
              AND UserId = @UserId COLLATE Latin1_General_BIN2
              AND IsActive = 1
            """, new { UserId = userId, UserName = userName });
        return rows > 0;
    }

    public async Task<bool> ChangePasswordAsync(string userId, string currentPasswordHash, string newPasswordHash, DateTime updatedTime)
    {
        using var conn = db.CreateConnection();
        // The current-hash test is part of the UPDATE: a wrong current password matches no row and changes nothing.
        var rows = await conn.ExecuteAsync("""
            UPDATE dbo.AppUser
            SET PasswordHash = @NewPasswordHash,
                PasswordUpdatedTime = @UpdatedTime,
                MustChangePassword = 0
            WHERE UserId = @UserId
              AND UserId = @UserId COLLATE Latin1_General_BIN2
              AND IsActive = 1
              AND PasswordHash = @CurrentPasswordHash
            """, new
        {
            UserId = userId,
            CurrentPasswordHash = currentPasswordHash,
            NewPasswordHash = newPasswordHash,
            UpdatedTime = updatedTime,
        });
        return rows > 0;
    }

    public async Task<bool> ResetPasswordAsync(string userId, string newPasswordHash, DateTime updatedTime)
    {
        using var conn = db.CreateConnection();
        // Exact UserId match (BIN2), like every other AppUser write here: never touches a near-duplicate key.
        var rows = await conn.ExecuteAsync("""
            UPDATE dbo.AppUser
            SET PasswordHash = @NewPasswordHash,
                PasswordUpdatedTime = @UpdatedTime,
                MustChangePassword = 1
            WHERE UserId = @UserId
              AND UserId = @UserId COLLATE Latin1_General_BIN2
            """, new { UserId = userId, NewPasswordHash = newPasswordHash, UpdatedTime = updatedTime });
        return rows > 0;
    }

    private static async Task<List<string>> GetRoleIdsAsync(IDbConnection conn, string userId) =>
        (await conn.QueryAsync<string>(
            "SELECT RoleId FROM dbo.AppUserRole WHERE UserId = @UserId ORDER BY RoleId",
            new { UserId = userId })).ToList();
}
