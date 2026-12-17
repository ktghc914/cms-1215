using CMS.API.Models;
using CMS.API.Repositories;

namespace CMS.API.Tests;

/// <summary>
/// In-memory IMenuGroupRepository seeded like database\menu.sql (Home 1 item, Admin 3, Course 3).
/// Items are only held so the item counts, the detail list and the delete guard have something to see.
/// </summary>
public class FakeMenuGroupRepository : IMenuGroupRepository
{
    private readonly List<MenuGroup> _groups =
    [
        new() { Pkid = 1, MenuGroupId = "Home", LabelZh = "首頁", LabelEn = "Home", Icon = "pi pi-home", SortOrder = 10, IsActive = true },
        new() { Pkid = 2, MenuGroupId = "Admin", LabelZh = "系統管理", LabelEn = "Admin", Icon = "pi pi-shield", SortOrder = 20, IsActive = true },
        new() { Pkid = 3, MenuGroupId = "Course", LabelZh = "課程管理", LabelEn = "Course", Icon = "pi pi-book", SortOrder = 30, IsActive = true },
    ];

    /// <summary>(MenuGroupId, item) pairs. Tests may add to it, e.g. an inactive item.</summary>
    public List<(string GroupId, MenuItemSummary Item)> Items { get; } =
    [
        ("Home", Item("FeaturedPromoItem", "上稿作業", "/featured-promo-items", "pi pi-megaphone", 10)),
        ("Admin", Item("AppUser", "使用者", "/app-users", "pi pi-users", 10)),
        ("Admin", Item("AppRole", "角色", "/app-roles", "pi pi-id-card", 20)),
        ("Admin", Item("PublishStatus", "發布狀態", "/publish-statuses", "pi pi-flag", 30)),
        ("Course", Item("Course", "課程", "/courses", "pi pi-book", 10)),
        ("Course", Item("Partner", "合作廠商", "/partners", "pi pi-briefcase", 20)),
        ("Course", Item("CourseGroup", "課程群組", "/course-groups", "pi pi-sitemap", 30)),
    ];

    private readonly object _lock = new();

    public static MenuItemSummary Item(string id, string labelZh, string route, string icon, int sortOrder, bool isActive = true) =>
        new() { MenuItemId = id, LabelZh = labelZh, LabelEn = id, Route = route, Icon = icon, SortOrder = sortOrder, IsActive = isActive };

    public Task<IEnumerable<MenuGroup>> GetAllAsync()
    {
        lock (_lock) return Task.FromResult<IEnumerable<MenuGroup>>(Ordered(_groups).Select(g => ToModel(g, false)).ToList());
    }

    public Task<IEnumerable<MenuGroup>> QueryAsync(MenuGroupQuery query)
    {
        lock (_lock)
        {
            IEnumerable<MenuGroup> q = _groups;
            if (!string.IsNullOrWhiteSpace(query.Keyword))
            {
                var k = query.Keyword.Trim();
                q = q.Where(g => Contains(g.MenuGroupId, k) || Contains(g.LabelZh, k) || Contains(g.LabelEn, k));
            }
            if (query.IsActive.HasValue) q = q.Where(g => g.IsActive == query.IsActive);
            return Task.FromResult<IEnumerable<MenuGroup>>(Ordered(q).Select(g => ToModel(g, false)).ToList());
        }
    }

    public Task<MenuGroup?> GetByIdAsync(string menuGroupId)
    {
        lock (_lock) return Task.FromResult(Find(menuGroupId) is { } g ? ToModel(g, true) : null);
    }

    public Task<bool> ExistsAsync(string menuGroupId)
    {
        lock (_lock) return Task.FromResult(Find(menuGroupId) is not null);
    }

    public Task<MenuGroup> CreateAsync(MenuGroupRequest request)
    {
        lock (_lock)
        {
            var row = new MenuGroup
            {
                Pkid = _groups.Count == 0 ? 1 : _groups.Max(g => g.Pkid) + 1,
                MenuGroupId = request.MenuGroupId,
            };
            Apply(row, request);
            _groups.Add(row);
            return Task.FromResult(ToModel(row, true));
        }
    }

    public Task<bool> UpdateAsync(MenuGroupRequest request)
    {
        lock (_lock)
        {
            var existing = Find(request.MenuGroupId);
            if (existing is null) return Task.FromResult(false);
            Apply(existing, request);
            return Task.FromResult(true);
        }
    }

    private Action? _beforeNextWrite;

    /// <summary>
    /// Runs <paramref name="concurrentChange"/> once, at the start of the next delete (after the controller's
    /// pre-check): simulates another user adding an item in between, which FK_MenuItem_MenuGroup then refuses.
    /// </summary>
    public void BeforeNextWrite(Action concurrentChange) => _beforeNextWrite = concurrentChange;

    public Task<WriteStatus> DeleteAsync(string menuGroupId)
    {
        lock (_lock)
        {
            var change = _beforeNextWrite;
            _beforeNextWrite = null;
            change?.Invoke();

            if (Find(menuGroupId) is null) return Task.FromResult(WriteStatus.NotFound);
            if (Items.Any(x => SameId(x.GroupId, menuGroupId))) return Task.FromResult(WriteStatus.InUse);
            _groups.RemoveAll(g => SameId(g.MenuGroupId, menuGroupId));
            return Task.FromResult(WriteStatus.Done);
        }
    }

    private static bool Contains(string? value, string keyword) =>
        value?.Contains(keyword, StringComparison.OrdinalIgnoreCase) == true;

    private static void Apply(MenuGroup row, MenuGroupRequest request)
    {
        row.LabelZh = request.LabelZh;
        row.LabelEn = request.LabelEn;
        row.Icon = request.Icon;
        row.SortOrder = request.SortOrder ?? 0;
        row.IsActive = request.IsActive;
    }

    // SQL Server's default collation is case-insensitive; mirror that here.
    private MenuGroup? Find(string id) => _groups.FirstOrDefault(g => SameId(g.MenuGroupId, id));

    private static IEnumerable<MenuGroup> Ordered(IEnumerable<MenuGroup> groups) =>
        groups.OrderBy(g => g.SortOrder).ThenBy(g => g.MenuGroupId, StringComparer.Ordinal);

    private static bool SameId(string a, string b) => a.Equals(b, StringComparison.OrdinalIgnoreCase);

    private MenuGroup ToModel(MenuGroup g, bool withItems)
    {
        var items = Items.Where(x => SameId(x.GroupId, g.MenuGroupId)).Select(x => x.Item)
            .OrderBy(i => i.SortOrder).ThenBy(i => i.MenuItemId, StringComparer.Ordinal).ToList();
        return new MenuGroup
        {
            Pkid = g.Pkid, MenuGroupId = g.MenuGroupId, LabelZh = g.LabelZh, LabelEn = g.LabelEn, Icon = g.Icon,
            SortOrder = g.SortOrder, IsActive = g.IsActive, ItemCount = items.Count,
            Items = withItems ? items : [],
        };
    }
}
