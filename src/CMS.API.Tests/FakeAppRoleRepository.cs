using CMS.API.Models;
using CMS.API.Repositories;

namespace CMS.API.Tests;

/// <summary>
/// In-memory IAppRoleRepository so API tests don't need SQL Server. Menu grants (MenuItemRole) live in
/// <paramref name="menus"/>: they feed MenuItemCount and are removed with the role, like the SQL repository.
/// </summary>
public class FakeAppRoleRepository(FakeMenuRepository? menus = null) : IAppRoleRepository
{
    private readonly FakeMenuRepository _menus = menus ?? new FakeMenuRepository();

    public static readonly AppUserLookup[] Users =
    [
        new() { UserId = "helen", UserName = "helen" },
        new() { UserId = "jenny", UserName = "Jenny_Tsao" },
        new() { UserId = "miles", UserName = "Miles Sun" },
    ];

    private readonly List<AppRoleRequest> _roles =
    [
        new() { Pkid = 1, RoleId = "Admin", RoleName = "Administrator", PermissionLevel = 1, Description = "系統管理員", UserIds = ["helen"] },
        new() { Pkid = 2, RoleId = "User", RoleName = "User", PermissionLevel = 100, Description = "一般使用者", UserIds = ["jenny", "miles"] },
    ];

    private readonly object _lock = new();

    public Task<IEnumerable<AppRole>> GetAllAsync()
    {
        lock (_lock) return Task.FromResult<IEnumerable<AppRole>>(_roles.Select(ToModel).ToList());
    }

    public Task<IEnumerable<AppRole>> QueryAsync(AppRoleQuery query)
    {
        lock (_lock)
        {
            IEnumerable<AppRoleRequest> q = _roles;
            if (!string.IsNullOrWhiteSpace(query.Keyword))
            {
                var k = query.Keyword.Trim();
                q = q.Where(r => Contains(r.RoleId, k) || Contains(r.RoleName, k) || Contains(r.Description, k));
            }
            if (query.PermissionLevelMin.HasValue) q = q.Where(r => r.PermissionLevel >= query.PermissionLevelMin);
            if (query.PermissionLevelMax.HasValue) q = q.Where(r => r.PermissionLevel <= query.PermissionLevelMax);
            if (!string.IsNullOrWhiteSpace(query.UserId)) q = q.Where(r => r.UserIds.Contains(query.UserId));
            return Task.FromResult<IEnumerable<AppRole>>(q.Select(ToModel).ToList());
        }
    }

    public Task<AppRole?> GetByIdAsync(string roleId)
    {
        lock (_lock) return Task.FromResult(Find(roleId) is { } r ? ToModel(r) : null);
    }

    public Task<bool> ExistsAsync(string roleId)
    {
        lock (_lock) return Task.FromResult(Find(roleId) is not null);
    }

    public Task<AppRole> CreateAsync(AppRoleRequest request)
    {
        lock (_lock)
        {
            var copy = Clone(request);
            copy.Pkid = _roles.Count == 0 ? 1 : _roles.Max(r => r.Pkid) + 1;
            _roles.Add(copy);
            return Task.FromResult(ToModel(copy));
        }
    }

    public Task<bool> UpdateAsync(AppRoleRequest request)
    {
        lock (_lock)
        {
            var existing = Find(request.RoleId);
            if (existing is null) return Task.FromResult(false);
            existing.RoleName = request.RoleName;
            existing.PermissionLevel = request.PermissionLevel;
            existing.Description = request.Description;
            existing.UserIds = request.UserIds.Distinct().ToList();
            return Task.FromResult(true);
        }
    }

    public Task<bool> DeleteAsync(string roleId)
    {
        lock (_lock)
        {
            if (_roles.RemoveAll(r => r.RoleId.Equals(roleId, StringComparison.OrdinalIgnoreCase)) == 0)
                return Task.FromResult(false);
            lock (_menus.Source) _menus.Source.Grants.RemoveAll(g => g.RoleId.Equals(roleId, StringComparison.OrdinalIgnoreCase));
            return Task.FromResult(true);
        }
    }

    // SQL Server's default collation is case-insensitive; mirror that here.
    private AppRoleRequest? Find(string roleId) =>
        _roles.FirstOrDefault(r => r.RoleId.Equals(roleId, StringComparison.OrdinalIgnoreCase));

    private int MenuItemCount(string roleId)
    {
        lock (_menus.Source) return _menus.Source.Grants.Count(g => g.RoleId.Equals(roleId, StringComparison.OrdinalIgnoreCase));
    }

    private static bool Contains(string? value, string keyword) =>
        value?.Contains(keyword, StringComparison.OrdinalIgnoreCase) == true;

    private static AppRoleRequest Clone(AppRoleRequest r) => new()
    {
        Pkid = r.Pkid, RoleId = r.RoleId, RoleName = r.RoleName,
        PermissionLevel = r.PermissionLevel, Description = r.Description,
        UserIds = r.UserIds.Distinct().ToList(),
    };

    private AppRole ToModel(AppRoleRequest r) => new()
    {
        Pkid = r.Pkid ?? 0, RoleId = r.RoleId, RoleName = r.RoleName,
        PermissionLevel = r.PermissionLevel, Description = r.Description,
        UserCount = r.UserIds.Count,
        MenuItemCount = MenuItemCount(r.RoleId),
        Users = Users.Where(u => r.UserIds.Contains(u.UserId)).ToList(),
    };
}
