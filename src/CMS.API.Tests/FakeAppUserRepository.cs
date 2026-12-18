using CMS.API.Models;
using CMS.API.Repositories;

namespace CMS.API.Tests;

/// <summary>In-memory IAppUserRepository so API tests don't need SQL Server.</summary>
public class FakeAppUserRepository : IAppUserRepository
{
    public static readonly AppRoleLookup[] Roles =
    [
        new() { RoleId = "Admin", RoleName = "Administrator" },
        new() { RoleId = "User", RoleName = "User" },
    ];

    public const string SeedHash = "seed-hash";

    private sealed class Row
    {
        public int Pkid;
        public string UserId = "";
        public string UserName = "";
        public bool IsActive;
        public string PasswordHash = "";
        public DateTime? PasswordUpdatedTime;
        public List<string> RoleIds = [];
    }

    private readonly List<Row> _users =
    [
        new() { Pkid = 1, UserId = "admin@example.com", UserName = "Admin User", IsActive = true, PasswordHash = SeedHash, RoleIds = ["Admin"] },
        new() { Pkid = 2, UserId = "helen@example.com", UserName = "Helen", IsActive = true, PasswordHash = SeedHash,
                PasswordUpdatedTime = new DateTime(2026, 3, 10, 15, 30, 0), RoleIds = ["Admin", "User"] },
        new() { Pkid = 3, UserId = "jenny_tsao@example.com", UserName = "Jenny Tsao", IsActive = false, PasswordHash = SeedHash,
                PasswordUpdatedTime = new DateTime(2026, 4, 1, 0, 0, 0), RoleIds = [] },
    ];

    private readonly object _lock = new();

    /// <summary>Stored hash for a user (test inspection only; never exposed by the API).</summary>
    public string? HashOf(string userId)
    {
        lock (_lock) return Find(userId)?.PasswordHash;
    }

    public DateTime? PasswordUpdatedTimeOf(string userId)
    {
        lock (_lock) return Find(userId)?.PasswordUpdatedTime;
    }

    public Task<IEnumerable<AppUser>> GetAllAsync()
    {
        lock (_lock) return Task.FromResult<IEnumerable<AppUser>>(Ordered(_users).Select(ToModel).ToList());
    }

    public Task<IEnumerable<AppUser>> QueryAsync(AppUserQuery query)
    {
        lock (_lock)
        {
            IEnumerable<Row> q = _users;
            if (!string.IsNullOrWhiteSpace(query.Keyword))
            {
                var k = query.Keyword.Trim();
                q = q.Where(u => Contains(u.UserId, k) || Contains(u.UserName, k));
            }
            if (query.IsActive.HasValue) q = q.Where(u => u.IsActive == query.IsActive);
            if (!string.IsNullOrWhiteSpace(query.RoleId))
                q = q.Where(u => u.RoleIds.Contains(query.RoleId, StringComparer.OrdinalIgnoreCase));
            if (query.PasswordUpdatedFrom is { } from)
                q = q.Where(u => u.PasswordUpdatedTime >= from.ToDateTime(TimeOnly.MinValue));
            if (query.PasswordUpdatedTo is { } to)
                q = q.Where(u => u.PasswordUpdatedTime < to.AddDays(1).ToDateTime(TimeOnly.MinValue));
            return Task.FromResult<IEnumerable<AppUser>>(Ordered(q).Select(ToModel).ToList());
        }
    }

    public Task<AppUser?> GetByIdAsync(string userId)
    {
        lock (_lock) return Task.FromResult(Find(userId) is { } u ? ToModel(u) : null);
    }

    public Task<bool> ExistsAsync(string userId)
    {
        lock (_lock) return Task.FromResult(Find(userId) is not null);
    }

    public Task<int> CountActiveInRoleAsync(string roleId, string exceptUserId)
    {
        lock (_lock)
            return Task.FromResult(_users.Count(u => u.IsActive && u.RoleIds.Contains(roleId)
                && !u.UserId.Equals(exceptUserId, StringComparison.OrdinalIgnoreCase)));
    }

    public Task<AppUser> CreateAsync(AppUserRequest request, string passwordHash)
    {
        lock (_lock)
        {
            var row = new Row
            {
                Pkid = _users.Count == 0 ? 1 : _users.Max(u => u.Pkid) + 1,
                UserId = request.UserId,
                UserName = request.UserName,
                IsActive = request.IsActive,
                PasswordHash = passwordHash,
                PasswordUpdatedTime = null,
                RoleIds = request.RoleIds.Distinct(StringComparer.OrdinalIgnoreCase).ToList(),
            };
            _users.Add(row);
            return Task.FromResult(ToModel(row));
        }
    }

    public Task<bool> UpdateAsync(AppUserRequest request)
    {
        lock (_lock)
        {
            var existing = Find(request.UserId);
            if (existing is null) return Task.FromResult(false);
            existing.UserName = request.UserName;
            existing.IsActive = request.IsActive;
            existing.RoleIds = request.RoleIds.Distinct(StringComparer.OrdinalIgnoreCase).ToList();
            return Task.FromResult(true);
        }
    }

    public Task<bool> DeleteAsync(string userId)
    {
        lock (_lock)
            return Task.FromResult(_users.RemoveAll(u => u.UserId.Equals(userId, StringComparison.OrdinalIgnoreCase)) > 0);
    }

    // SQL Server's default collation is case-insensitive; mirror that here.
    private Row? Find(string userId) =>
        _users.FirstOrDefault(u => u.UserId.Equals(userId, StringComparison.OrdinalIgnoreCase));

    private static IEnumerable<Row> Ordered(IEnumerable<Row> rows) => rows.OrderByDescending(u => u.Pkid);

    private static bool Contains(string value, string keyword) =>
        value.Contains(keyword, StringComparison.OrdinalIgnoreCase);

    private static AppUser ToModel(Row u) => new()
    {
        Pkid = u.Pkid, UserId = u.UserId, UserName = u.UserName, IsActive = u.IsActive,
        PasswordUpdatedTime = u.PasswordUpdatedTime,
        RoleCount = u.RoleIds.Count,
        Roles = Roles.Where(r => u.RoleIds.Contains(r.RoleId, StringComparer.OrdinalIgnoreCase)).ToList(),
    };
}
