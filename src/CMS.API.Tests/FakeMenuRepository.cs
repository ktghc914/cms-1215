using CMS.API.Models;
using CMS.API.Repositories;

namespace CMS.API.Tests;

/// <summary>
/// In-memory IMenuRepository seeded like database\menu.sql: Home / Admin / Course with today's items,
/// and grants for User on every Home and Course item. Tests change <see cref="Source"/> directly.
/// </summary>
public class FakeMenuRepository : IMenuRepository
{
    public MenuSource Source { get; } = new()
    {
        Groups =
        [
            new() { MenuGroupId = "Home", LabelZh = "首頁", LabelEn = "Home", Icon = "pi pi-home", SortOrder = 10, IsActive = true },
            new() { MenuGroupId = "Admin", LabelZh = "系統管理", LabelEn = "Admin", Icon = "pi pi-shield", SortOrder = 20, IsActive = true },
            new() { MenuGroupId = "Course", LabelZh = "課程管理", LabelEn = "Course", Icon = "pi pi-book", SortOrder = 30, IsActive = true },
        ],
        Items =
        [
            Item("FeaturedPromoItem", "Home", "上稿作業", "/featured-promo-items", "pi pi-megaphone", 10),
            Item("AppUser", "Admin", "使用者", "/app-users", "pi pi-users", 10),
            Item("AppRole", "Admin", "角色", "/app-roles", "pi pi-id-card", 20),
            Item("PublishStatus", "Admin", "發布狀態", "/publish-statuses", "pi pi-flag", 30),
            Item("Course", "Course", "課程", "/courses", "pi pi-book", 10),
            Item("Partner", "Course", "合作廠商", "/partners", "pi pi-briefcase", 20),
            Item("CourseGroup", "Course", "課程群組", "/course-groups", "pi pi-sitemap", 30),
        ],
        Grants =
        [
            new() { RoleId = "User", MenuItemId = "FeaturedPromoItem" },
            new() { RoleId = "User", MenuItemId = "Course" },
            new() { RoleId = "User", MenuItemId = "Partner" },
            new() { RoleId = "User", MenuItemId = "CourseGroup" },
        ],
    };

    private static MenuSourceItem Item(string id, string groupId, string labelZh, string route, string icon, int sortOrder) =>
        new()
        {
            MenuItemId = id, MenuGroupId = groupId, LabelZh = labelZh, LabelEn = id, Route = route,
            Icon = icon, SortOrder = sortOrder, IsActive = true,
        };

    public MenuSourceGroup Group(string id) => Source.Groups.Single(g => g.MenuGroupId == id);
    public MenuSourceItem ItemById(string id) => Source.Items.Single(i => i.MenuItemId == id);

    public void Grant(string roleId, params string[] itemIds) =>
        Source.Grants.AddRange(itemIds.Select(id => new MenuItemGrant { RoleId = roleId, MenuItemId = id }));

    /// <summary>A copy, so the code under test can't change the fake's state.</summary>
    public Task<MenuSource> GetSourceAsync() => Task.FromResult(new MenuSource
    {
        Groups = Source.Groups.Select(g => new MenuSourceGroup
        {
            MenuGroupId = g.MenuGroupId, LabelZh = g.LabelZh, LabelEn = g.LabelEn, Icon = g.Icon,
            SortOrder = g.SortOrder, IsActive = g.IsActive,
        }).ToList(),
        Items = Source.Items.Select(i => new MenuSourceItem
        {
            MenuItemId = i.MenuItemId, MenuGroupId = i.MenuGroupId, LabelZh = i.LabelZh, LabelEn = i.LabelEn,
            Route = i.Route, Icon = i.Icon, SortOrder = i.SortOrder, IsActive = i.IsActive,
        }).ToList(),
        Grants = Source.Grants.Select(x => new MenuItemGrant { RoleId = x.RoleId, MenuItemId = x.MenuItemId }).ToList(),
    });
}
