using CMS.API.Models;
using CMS.API.Repositories;

namespace CMS.API.Tests;

/// <summary>
/// In-memory IMenuItemRepository seeded like database\menu.sql: Home / Admin / Course groups, seven items,
/// and User granted FeaturedPromoItem, Course, Partner and CourseGroup. Tests change state via <see cref="Find"/> / <see cref="Grants"/>.
/// Grants live in <see cref="FakeMenuRepository"/>, so /api/menuAuthorization changes show up here too.
/// </summary>
public class FakeMenuItemRepository(FakeMenuRepository menus) : IMenuItemRepository
{
    public static readonly MenuGroupLookup[] Groups =
    [
        new() { MenuGroupId = "Home", LabelZh = "首頁", LabelEn = "Home" },
        new() { MenuGroupId = "Admin", LabelZh = "系統管理", LabelEn = "Admin" },
        new() { MenuGroupId = "Course", LabelZh = "課程管理", LabelEn = "Course" },
    ];

    private readonly List<MenuItemRequest> _items =
    [
        Item(1, "FeaturedPromoItem", "Home", "上稿作業", "/featured-promo-items", "pi pi-megaphone", 10),
        Item(2, "AppUser", "Admin", "使用者", "/app-users", "pi pi-users", 10),
        Item(3, "AppRole", "Admin", "角色", "/app-roles", "pi pi-id-card", 20),
        Item(4, "PublishStatus", "Admin", "發布狀態", "/publish-statuses", "pi pi-flag", 30),
        Item(5, "Course", "Course", "課程", "/courses", "pi pi-book", 10),
        Item(6, "Partner", "Course", "合作廠商", "/partners", "pi pi-briefcase", 20),
        Item(7, "CourseGroup", "Course", "課程群組", "/course-groups", "pi pi-sitemap", 30),
    ];

    /// <summary>MenuItemRole rows: shared with the menu fake (seeded with the User grants), like the real table.</summary>
    public List<MenuItemGrant> Grants => menus.Source.Grants;

    private readonly object _lock = new();

    private static MenuItemRequest Item(int pkid, string id, string groupId, string labelZh, string route, string icon, int sortOrder) =>
        new()
        {
            Pkid = pkid, MenuItemId = id, MenuGroupId = groupId, LabelZh = labelZh, LabelEn = id, Route = route,
            Icon = icon, SortOrder = sortOrder, IsActive = true,
        };

    // SQL Server's default collation is case-insensitive; mirror that here.
    public MenuItemRequest? Find(string menuItemId) =>
        _items.FirstOrDefault(i => i.MenuItemId.Equals(menuItemId, StringComparison.OrdinalIgnoreCase));

    public Task<IEnumerable<MenuItem>> GetAllAsync() => QueryAsync(new MenuItemQuery());

    public Task<IEnumerable<MenuItem>> QueryAsync(MenuItemQuery query)
    {
        lock (_lock)
        {
            IEnumerable<MenuItemRequest> q = _items;
            if (!string.IsNullOrWhiteSpace(query.Keyword))
            {
                var k = query.Keyword.Trim();
                q = q.Where(i => Contains(i.MenuItemId, k) || Contains(i.LabelZh, k) || Contains(i.LabelEn, k) || Contains(i.Route, k));
            }
            if (!string.IsNullOrWhiteSpace(query.MenuGroupId))
                q = q.Where(i => i.MenuGroupId.Equals(query.MenuGroupId, StringComparison.OrdinalIgnoreCase));
            if (query.IsActive.HasValue) q = q.Where(i => i.IsActive == query.IsActive);
            return Task.FromResult<IEnumerable<MenuItem>>(q.Select(ToModel).ToList());
        }
    }

    public Task<MenuItem?> GetByIdAsync(string menuItemId)
    {
        lock (_lock) return Task.FromResult(Find(menuItemId) is { } i ? ToModel(i) : null);
    }

    public Task<bool> ExistsAsync(string menuItemId)
    {
        lock (_lock) return Task.FromResult(Find(menuItemId) is not null);
    }

    private Action? _beforeNextWrite;

    /// <summary>
    /// Runs <paramref name="concurrentChange"/> once, at the start of the next Create / Update / Delete, i.e. after
    /// the controller's pre-checks: simulates another user committing in between. The write then hits the same
    /// constraints the database enforces (PK, UX_MenuItem_Route, FK from MenuItemRole).
    /// </summary>
    public void BeforeNextWrite(Action concurrentChange) => _beforeNextWrite = concurrentChange;

    /// <summary>Adds a row directly (no constraint checks), e.g. inside <see cref="BeforeNextWrite"/>.</summary>
    public void Seed(MenuItemRequest request)
    {
        lock (_lock)
        {
            var copy = Clone(request);
            copy.Pkid = _items.Count == 0 ? 1 : _items.Max(i => i.Pkid) + 1;
            _items.Add(copy);
        }
    }

    private void RunConcurrentChange()
    {
        var change = _beforeNextWrite;
        _beforeNextWrite = null;
        change?.Invoke();
    }

    private bool RouteTaken(string route, string? exceptMenuItemId) =>
        _items.Any(i =>
            i.Route.Equals(route, StringComparison.OrdinalIgnoreCase) &&
            !i.MenuItemId.Equals(exceptMenuItemId ?? string.Empty, StringComparison.OrdinalIgnoreCase));

    public Task<bool> RouteInUseAsync(string route, string? exceptMenuItemId)
    {
        lock (_lock) return Task.FromResult(RouteTaken(route, exceptMenuItemId));
    }

    public Task<(WriteStatus Status, MenuItem? Created)> CreateAsync(MenuItemRequest request)
    {
        lock (_lock)
        {
            RunConcurrentChange();
            if (Find(request.MenuItemId) is not null) return Task.FromResult<(WriteStatus, MenuItem?)>((WriteStatus.DuplicateKey, null));
            if (RouteTaken(request.Route, null)) return Task.FromResult<(WriteStatus, MenuItem?)>((WriteStatus.DuplicateRoute, null));

            var copy = Clone(request);
            copy.Pkid = _items.Count == 0 ? 1 : _items.Max(i => i.Pkid) + 1;
            _items.Add(copy);
            return Task.FromResult<(WriteStatus, MenuItem?)>((WriteStatus.Done, ToModel(copy)));
        }
    }

    public Task<WriteStatus> UpdateAsync(MenuItemRequest request)
    {
        lock (_lock)
        {
            RunConcurrentChange();
            var existing = Find(request.MenuItemId);
            if (existing is null) return Task.FromResult(WriteStatus.NotFound);
            if (RouteTaken(request.Route, request.MenuItemId)) return Task.FromResult(WriteStatus.DuplicateRoute);

            existing.MenuGroupId = request.MenuGroupId;
            existing.LabelZh = request.LabelZh;
            existing.LabelEn = request.LabelEn;
            existing.Route = request.Route;
            existing.Icon = request.Icon;
            existing.SortOrder = request.SortOrder;
            existing.IsActive = request.IsActive;
            return Task.FromResult(WriteStatus.Done);
        }
    }

    public Task<WriteStatus> DeleteAsync(string menuItemId)
    {
        lock (_lock)
        {
            RunConcurrentChange();
            if (Find(menuItemId) is null) return Task.FromResult(WriteStatus.NotFound);
            if (Grants.Any(g => g.MenuItemId.Equals(menuItemId, StringComparison.OrdinalIgnoreCase)))
                return Task.FromResult(WriteStatus.InUse);

            _items.RemoveAll(i => i.MenuItemId.Equals(menuItemId, StringComparison.OrdinalIgnoreCase));
            return Task.FromResult(WriteStatus.Done);
        }
    }

    private static bool Contains(string? value, string keyword) =>
        value?.Contains(keyword, StringComparison.OrdinalIgnoreCase) == true;

    private static MenuItemRequest Clone(MenuItemRequest r) => new()
    {
        Pkid = r.Pkid, MenuItemId = r.MenuItemId, MenuGroupId = r.MenuGroupId, LabelZh = r.LabelZh, LabelEn = r.LabelEn,
        Route = r.Route, Icon = r.Icon, SortOrder = r.SortOrder, IsActive = r.IsActive,
    };

    private MenuItem ToModel(MenuItemRequest r)
    {
        var group = Groups.FirstOrDefault(g => g.MenuGroupId == r.MenuGroupId);
        var roleIds = Grants.Where(g => g.MenuItemId.Equals(r.MenuItemId, StringComparison.OrdinalIgnoreCase))
            .Select(g => g.RoleId).ToList();
        return new MenuItem
        {
            Pkid = r.Pkid, MenuItemId = r.MenuItemId, MenuGroupId = r.MenuGroupId, LabelZh = r.LabelZh, LabelEn = r.LabelEn,
            Route = r.Route, Icon = r.Icon, SortOrder = r.SortOrder, IsActive = r.IsActive,
            MenuGroupLabelZh = group?.LabelZh, MenuGroupLabelEn = group?.LabelEn,
            GrantCount = roleIds.Count,
            Roles = FakeAppUserRepository.Roles.Where(x => roleIds.Contains(x.RoleId)).ToList(),
        };
    }
}
