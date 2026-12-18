using CMS.API.Models;
using CMS.API.Repositories;
using CMS.API.Security;

namespace CMS.API.Tests;

/// <summary>In-memory IAuthRepository mirroring the SQL rules: exact UserId, IsActive, hash match.</summary>
public class FakeAuthRepository : IAuthRepository
{
    public const string Password = "P@ssw0rd!";
    public const string DefaultUserId = "default@example.com";   // stored hash = the fake system default password

    private sealed class Row(string userId, string userName, bool isActive, string passwordHash, string[] roleIds)
    {
        public string UserId { get; } = userId;
        public string UserName { get; set; } = userName;
        public bool IsActive { get; } = isActive;
        public string PasswordHash { get; set; } = passwordHash;
        public DateTime? PasswordUpdatedTime { get; set; }
        public bool MustChangePassword { get; set; }
        public string[] RoleIds { get; set; } = roleIds;
    }

    private readonly List<Row> _users =
    [
        new("admin@example.com", "Admin User", true, PasswordHasher.Sha256Hex(Password), ["Admin", "User"]),
        new("noroles@example.com", "No Roles", true, PasswordHasher.Sha256Hex(Password), []),
        new(DefaultUserId, "Default User", true, PasswordHasher.Sha256Hex(FakeSysConfigRepository.TestDefaultPassword), ["Admin", "User"]),
        new("inactive@example.com", "Inactive User", false, PasswordHasher.Sha256Hex(Password), ["User"]),
    ];

    public Task<StoredCredential?> FindCredentialAsync(string userId)
    {
        var row = FindActive(userId);
        return Task.FromResult<StoredCredential?>(row is null ? null : new StoredCredential(ToAuthUser(row)!, row.PasswordHash, row.MustChangePassword));
    }

    public Task<bool> UpgradePasswordHashAsync(string userId, string currentPasswordHash, string newPasswordHash)
    {
        var row = FindActive(userId);
        if (row is null || !string.Equals(row.PasswordHash, currentPasswordHash, StringComparison.Ordinal)) return Task.FromResult(false);

        row.PasswordHash = newPasswordHash;   // PasswordUpdatedTime stays: an upgrade is not a password change
        return Task.FromResult(true);
    }

    /// <summary>Makes the user exist with exactly these roles (added active if new; an existing user keeps its other fields).</summary>
    public void EnsureUser(AuthUser user)
    {
        if (Find(user.UserId) is { } row) row.RoleIds = [.. user.RoleIds];
        else _users.Add(new Row(user.UserId, user.UserName, true, PasswordHasher.Sha256Hex(Password), [.. user.RoleIds]));
    }

    public Task<AuthUser?> GetProfileAsync(string userId) => Task.FromResult(ToAuthUser(FindActive(userId)));

    public Task<bool> UpdateUserNameAsync(string userId, string userName)
    {
        var row = FindActive(userId);
        if (row is not null) row.UserName = userName;
        return Task.FromResult(row is not null);
    }

    public Task<bool> ChangePasswordAsync(string userId, string currentPasswordHash, string newPasswordHash, DateTime updatedTime)
    {
        var row = FindActive(userId);
        if (row is null || !string.Equals(row.PasswordHash, currentPasswordHash, StringComparison.OrdinalIgnoreCase))
            return Task.FromResult(false);

        row.PasswordHash = newPasswordHash;
        row.PasswordUpdatedTime = updatedTime;
        row.MustChangePassword = false;
        return Task.FromResult(true);
    }

    public Task<bool> ResetPasswordAsync(string userId, string newPasswordHash, DateTime updatedTime)
    {
        var row = Find(userId);
        if (row is null) return Task.FromResult(false);

        row.PasswordHash = newPasswordHash;
        row.PasswordUpdatedTime = updatedTime;
        row.MustChangePassword = true;
        return Task.FromResult(true);
    }

    /// <summary>Test helper: the stored PasswordHash, or null when the user doesn't exist.</summary>
    public string? PasswordHashOf(string userId) => Find(userId)?.PasswordHash;

    /// <summary>Test helper: the stored PasswordUpdatedTime (null until the first change).</summary>
    public DateTime? PasswordUpdatedTimeOf(string userId) => Find(userId)?.PasswordUpdatedTime;

    /// <summary>Test helper: the stored UserName, or null when the user doesn't exist.</summary>
    public string? UserNameOf(string userId) => Find(userId)?.UserName;

    private Row? Find(string userId) =>
        _users.FirstOrDefault(u => string.Equals(u.UserId, userId, StringComparison.Ordinal));

    private Row? FindActive(string userId) => Find(userId) is { IsActive: true } row ? row : null;

    private static AuthUser? ToAuthUser(Row? row) => row is null
        ? null
        : new AuthUser { UserId = row.UserId, UserName = row.UserName, RoleIds = [.. row.RoleIds], PasswordUpdatedTime = row.PasswordUpdatedTime };
}
