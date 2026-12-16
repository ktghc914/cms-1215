using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using CMS.API.Models;
using CMS.API.Security;

namespace CMS.API.Tests;

/// <summary>
/// GET /api/menu/mine: the caller's menu, filtered by their token's roles (see MenuVisibility).
/// The fake repository starts with the seeded menu (User granted every Home and Course item).
/// </summary>
public class MenuApiTests : IDisposable
{
    private const string Url = "/api/menu/mine";

    private readonly CmsApiFactory _factory = new();

    public void Dispose() => _factory.Dispose();

    /// <summary>A client signed in with exactly <paramref name="roles"/>.</summary>
    private HttpClient ClientWithRoles(params string[] roles)
    {
        var client = _factory.CreateAnonymousClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer",
            JwtTokenService.CreateToken(
                new AuthUser { UserId = "someone@example.com", UserName = "Someone", RoleIds = [.. roles] },
                FakeSysConfigRepository.TestSymmetricSecurityKey, DateTime.UtcNow));
        return client;
    }

    private async Task<List<MyMenuGroup>> MenuOf(params string[] roles)
    {
        using var client = ClientWithRoles(roles);
        var response = await client.GetAsync(Url);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<List<MyMenuGroup>>())!;
    }

    private static string[] GroupIds(List<MyMenuGroup> menu) => [.. menu.Select(g => g.MenuGroupId)];

    private static string[] ItemIds(List<MyMenuGroup> menu) =>
        [.. menu.SelectMany(g => g.Items).Select(i => i.MenuItemId)];

    // ---- role filtering ----

    [Fact]
    public async Task User_GetsHomeAndCourseOnly_WithLabelsIconsAndRoutes()
    {
        var menu = await MenuOf("User");

        Assert.Equal(["Home", "Course"], GroupIds(menu));
        var home = menu[0];
        Assert.Equal("首頁", home.LabelZh);
        Assert.Equal("Home", home.LabelEn);
        Assert.Equal("pi pi-home", home.Icon);
        var item = Assert.Single(home.Items);
        Assert.Equal("FeaturedPromoItem", item.MenuItemId);
        Assert.Equal("上稿作業", item.LabelZh);
        Assert.Equal("FeaturedPromoItem", item.LabelEn);
        Assert.Equal("pi pi-megaphone", item.Icon);
        Assert.Equal("/featured-promo-items", item.Route);
        Assert.Equal(["Course", "Partner", "CourseGroup"], menu[1].Items.Select(i => i.MenuItemId));
    }

    [Fact]
    public async Task Response_UsesTheCamelCaseShapeTheUiReads()
    {
        using var client = ClientWithRoles("User");

        var json = await client.GetStringAsync(Url);

        Assert.StartsWith(
            """[{"menuGroupId":"Home","labelZh":"首頁","labelEn":"Home","icon":"pi pi-home","items":[{"menuItemId":"FeaturedPromoItem","labelZh":"上稿作業","labelEn":"FeaturedPromoItem","icon":"pi pi-megaphone","route":"/featured-promo-items"}]},""",
            System.Text.RegularExpressions.Regex.Unescape(json));
    }

    [Fact]
    public async Task Admin_GetsTheFullTree_WithoutAnyGrants()
    {
        Assert.DoesNotContain(_factory.Menus.Source.Grants, g => g.RoleId == "Admin");

        var menu = await MenuOf("Admin");

        Assert.Equal(["Home", "Admin", "Course"], GroupIds(menu));
        Assert.Equal(
            ["FeaturedPromoItem", "AppUser", "AppRole", "PublishStatus", "Course", "Partner", "CourseGroup"],
            ItemIds(menu));
    }

    [Fact]
    public async Task SeveralRoles_GetTheUnionOfTheirGrants()
    {
        _factory.Menus.Grant("Editor", "PublishStatus", "Course");   // overlaps User on Course

        var menu = await MenuOf("User", "Editor");

        Assert.Equal(["Home", "Admin", "Course"], GroupIds(menu));
        Assert.Equal(["FeaturedPromoItem", "PublishStatus", "Course", "Partner", "CourseGroup"], ItemIds(menu));
    }

    [Fact]
    public async Task RoleWithoutGrants_GetsAnEmptyMenu()
    {
        Assert.Empty(await MenuOf("Guest"));
        Assert.Empty(await MenuOf());
    }

    [Theory]
    [InlineData("admin")]
    [InlineData("Administrator")]
    public async Task OnlyTheExactAdminRole_BypassesGrants(string role)
    {
        Assert.Empty(await MenuOf(role));
    }

    [Fact]
    public async Task NoToken_Returns401()
    {
        using var client = _factory.CreateAnonymousClient();

        var response = await client.GetAsync(Url);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    // ---- ordering ----

    [Fact]
    public async Task GroupsAndItems_AreOrderedBySortOrder_ThenId()
    {
        _factory.Menus.Group("Course").SortOrder = 1;            // Course before Home
        _factory.Menus.Group("Admin").SortOrder = 1;             // tie with Course: Admin < Course by Id
        _factory.Menus.ItemById("CourseGroup").SortOrder = 5;    // first in Course
        _factory.Menus.ItemById("Partner").SortOrder = 10;       // tie with Course (10): Course < Partner by Id
        _factory.Menus.Source.Groups.Reverse();                  // storage order must not matter
        _factory.Menus.Source.Items.Reverse();

        var menu = await MenuOf("Admin");

        Assert.Equal(["Admin", "Course", "Home"], GroupIds(menu));
        Assert.Equal(["CourseGroup", "Course", "Partner"], menu[1].Items.Select(i => i.MenuItemId));
        Assert.Equal(["AppUser", "AppRole", "PublishStatus"], menu[0].Items.Select(i => i.MenuItemId));
    }

    // ---- switched off ----

    [Theory]
    [InlineData("User")]
    [InlineData("Admin")]
    public async Task InactiveItem_IsHiddenFromEveryone(string role)
    {
        _factory.Menus.ItemById("Partner").IsActive = false;

        var menu = await MenuOf(role);

        Assert.DoesNotContain("Partner", ItemIds(menu));
        Assert.Contains("CourseGroup", ItemIds(menu));
    }

    [Theory]
    [InlineData("User")]
    [InlineData("Admin")]
    public async Task InactiveGroup_HidesTheGroupAndAllItsItems_FromEveryone(string role)
    {
        _factory.Menus.Group("Course").IsActive = false;   // its items stay active

        var menu = await MenuOf(role);

        Assert.DoesNotContain("Course", GroupIds(menu));
        Assert.DoesNotContain("Partner", ItemIds(menu));
        Assert.Contains("Home", GroupIds(menu));
    }

    [Theory]
    [InlineData("User")]
    [InlineData("Admin")]
    public async Task GroupWhoseItemsAreAllInactive_IsLeftOut(string role)
    {
        _factory.Menus.ItemById("FeaturedPromoItem").IsActive = false;

        var menu = await MenuOf(role);

        Assert.DoesNotContain("Home", GroupIds(menu));
    }
}
