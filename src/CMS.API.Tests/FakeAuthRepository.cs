using CMS.API.Models;
using CMS.API.Repositories;
using CMS.API.Security;

namespace CMS.API.Tests;

/// <summary>In-memory IAuthRepository mirroring the SQL rules: exact UserId, IsActive, hash match.</summary>
public class FakeAuthRepository : IAuthRepository
{
    public const string Password = "P@ssw0rd!";

    private sealed record Row(string UserId, string UserName, bool IsActive, string PasswordHash, string[] RoleIds);

    private readonly List<Row> _users =
    [
        new("admin@example.com", "Admin User", true, PasswordHasher.Sha256Hex(Password), ["Admin", "User"]),
        new("noroles@example.com", "No Roles", true, PasswordHasher.Sha256Hex(Password), []),
        new("inactive@example.com", "Inactive User", false, PasswordHasher.Sha256Hex(Password), ["User"]),
    ];

    public Task<AuthUser?> FindByCredentialsAsync(string userId, string passwordHash)
    {
        var row = _users.FirstOrDefault(u =>
            string.Equals(u.UserId, userId, StringComparison.Ordinal) &&
            u.IsActive &&
            string.Equals(u.PasswordHash, passwordHash, StringComparison.OrdinalIgnoreCase));
        return Task.FromResult(row is null
            ? null
            : new AuthUser { UserId = row.UserId, UserName = row.UserName, RoleIds = [.. row.RoleIds] });
    }
}
