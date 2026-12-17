using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using CMS.API.Models;
using CMS.API.Security;

namespace CMS.API.Tests;

/// <summary>
/// /api/menuItems (Admin only). The fake repository starts with the seeded menu: Home / Admin / Course groups,
/// seven items, and User granted FeaturedPromoItem, Course, Partner and CourseGroup.
/// </summary>
public class MenuItemsApiTests : IDisposable
{
    private const string Base = "/api/menuItems";
    private readonly CmsApiFactory _factory = new();
    private readonly HttpClient _client;

    public MenuItemsApiTests() => _client = _factory.CreateClient();

    public void Dispose()
    {
        _client.Dispose();
        _factory.Dispose();
    }

    private static MenuItemRequest NewItem(string id = "Report", string route = "/reports") => new()
    {
        MenuItemId = id, MenuGroupId = "Admin", LabelZh = "報表", LabelEn = id, Route = route,
        Icon = "pi pi-chart-bar", SortOrder = 90, IsActive = true,
    };

    private async Task<List<MenuItem>> PostQuery(MenuItemQuery query)
    {
        var response = await _client.PostAsJsonAsync($"{Base}/query", query);
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<List<MenuItem>>())!;
    }

    // ---- list / filter ----

    [Fact]
    public async Task GetAll_ReturnsEveryItemWithGroupLabelAndGrantCount()
    {
        var items = await _client.GetFromJsonAsync<List<MenuItem>>(Base);

        Assert.Equal(7, items!.Count);
        var course = items.Single(i => i.MenuItemId == "Course");
        Assert.Equal("課程管理", course.MenuGroup!.LabelZh);
        Assert.Equal(1, course.GrantCount);
        Assert.Equal(0, items.Single(i => i.MenuItemId == "AppUser").GrantCount);
    }

    [Fact]
    public async Task Query_ByGroup_ReturnsOnlyThatGroupsItems()
    {
        var result = await PostQuery(new MenuItemQuery { MenuGroupId = "Admin" });

        Assert.Equal(["AppRole", "AppUser", "PublishStatus"], result.Select(i => i.MenuItemId).Order());
    }

    [Fact]
    public async Task Query_ByKeyword_MatchesIdLabelOrRoute()
    {
        Assert.Equal(["Partner"], (await PostQuery(new MenuItemQuery { Keyword = "廠商" })).Select(i => i.MenuItemId));
        Assert.Equal(["CourseGroup"], (await PostQuery(new MenuItemQuery { Keyword = "/course-g" })).Select(i => i.MenuItemId));
    }

    [Fact]
    public async Task Query_ByIsActive_Filters()
    {
        _factory.MenuItems.Find("Partner")!.IsActive = false;

        Assert.Equal(["Partner"], (await PostQuery(new MenuItemQuery { IsActive = false })).Select(i => i.MenuItemId));
        Assert.Equal(6, (await PostQuery(new MenuItemQuery { IsActive = true })).Count);
    }

    // ---- view ----

    [Fact]
    public async Task GetById_IncludesGrantCountAndGrantedRoles()
    {
        var item = await _client.GetFromJsonAsync<MenuItem>($"{Base}/Course");

        Assert.Equal("/courses", item!.Route);
        Assert.Equal(1, item.GrantCount);
        Assert.Equal(["User"], item.Roles.Select(r => r.RoleId));
    }

    [Fact]
    public async Task GetById_Unknown_Returns404()
    {
        var response = await _client.GetAsync($"{Base}/Nope");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    // ---- create ----

    [Fact]
    public async Task Create_Valid_Returns201AndStoresTrimmedItem()
    {
        var request = NewItem();
        request.LabelZh = "  報表  ";

        var response = await _client.PostAsJsonAsync(Base, request);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var stored = await _client.GetFromJsonAsync<MenuItem>($"{Base}/Report");
        Assert.Equal("報表", stored!.LabelZh);
        Assert.Equal("/reports", stored.Route);
        Assert.Equal("系統管理", stored.MenuGroup!.LabelZh);
    }

    public static TheoryData<string, string> InvalidFields => new()
    {
        { "MenuItemId", "" },
        { "MenuItemId", new string('x', 51) },
        { "MenuGroupId", "" },
        { "LabelZh", "" },
        { "LabelZh", new string('x', 101) },
        { "LabelEn", "" },
        { "LabelEn", new string('x', 101) },
        { "Route", "" },
        { "Route", "/" + new string('x', 200) },
        { "Route", "reports" },
        { "Icon", new string('x', 101) },
    };

    [Theory]
    [MemberData(nameof(InvalidFields))]
    public async Task Create_InvalidField_Returns400(string field, string value)
    {
        var request = NewItem();
        typeof(MenuItemRequest).GetProperty(field)!.SetValue(request, value);

        var response = await _client.PostAsJsonAsync(Base, request);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Null(_factory.MenuItems.Find("Report"));
    }

    [Fact]
    public async Task Create_FieldsAtMaxLength_Succeed()
    {
        var request = NewItem(new string('x', 50), "/" + new string('r', 199));
        request.LabelZh = new string('中', 100);
        request.LabelEn = new string('e', 100);
        request.Icon = new string('i', 100);

        var response = await _client.PostAsJsonAsync(Base, request);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
    }

    [Fact]
    public async Task Create_UnknownGroup_Returns400()
    {
        var request = NewItem();
        request.MenuGroupId = "Nope";

        var response = await _client.PostAsJsonAsync(Base, request);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Contains("MenuGroupId", await response.Content.ReadAsStringAsync());
        Assert.Null(_factory.MenuItems.Find("Report"));
    }

    [Fact]
    public async Task Create_DuplicateMenuItemId_Returns409()
    {
        var response = await _client.PostAsJsonAsync(Base, NewItem("course"));

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
    }

    [Fact]
    public async Task Create_DuplicateRoute_Returns409()
    {
        var response = await _client.PostAsJsonAsync(Base, NewItem(route: "/Courses"));

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Contains("/Courses", await response.Content.ReadAsStringAsync());
        Assert.Null(_factory.MenuItems.Find("Report"));
    }

    // ---- concurrent writes: the database refuses what slipped past the pre-check (story 35) ----

    [Fact]
    public async Task Create_RouteTakenConcurrently_Returns409WithRouteMessage()
    {
        _factory.MenuItems.BeforeNextWrite(() => _factory.MenuItems.Seed(NewItem("Other", "/reports")));

        var response = await _client.PostAsJsonAsync(Base, NewItem());

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        var problem = await response.Content.ReadFromJsonAsync<Microsoft.AspNetCore.Mvc.ProblemDetails>();
        Assert.Equal("路徑 /reports 已被其他選單項目使用。", problem!.Title);
        Assert.Null(_factory.MenuItems.Find("Report"));
    }

    [Fact]
    public async Task Create_IdTakenConcurrently_Returns409WithIdMessage()
    {
        _factory.MenuItems.BeforeNextWrite(() => _factory.MenuItems.Seed(NewItem("Report", "/other")));

        var response = await _client.PostAsJsonAsync(Base, NewItem());

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        var problem = await response.Content.ReadFromJsonAsync<Microsoft.AspNetCore.Mvc.ProblemDetails>();
        Assert.Equal("MenuItemId 'Report' already exists.", problem!.Title);
        Assert.Equal("/other", _factory.MenuItems.Find("Report")!.Route);
    }

    [Fact]
    public async Task Update_RouteTakenConcurrently_Returns409AndChangesNothing()
    {
        _factory.MenuItems.BeforeNextWrite(() => _factory.MenuItems.Seed(NewItem("Other", "/reports")));

        var response = await _client.PutAsJsonAsync(Base, NewItem("Partner", "/reports"));

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Contains("/reports", await response.Content.ReadAsStringAsync());
        Assert.Equal("/partners", _factory.MenuItems.Find("Partner")!.Route);
    }

    [Fact]
    public async Task Delete_GrantAddedConcurrently_Returns409WithGrantCountAndKeepsItem()
    {
        _factory.MenuItems.BeforeNextWrite(() =>
            _factory.MenuItems.Grants.Add(new MenuItemGrant { RoleId = "User", MenuItemId = "AppUser" }));

        var response = await _client.DeleteAsync($"{Base}/AppUser");

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        var problem = await response.Content.ReadFromJsonAsync<Microsoft.AspNetCore.Mvc.ProblemDetails>();
        Assert.Contains("授權", problem!.Title);
        Assert.Equal("1", problem.Extensions["grantCount"]!.ToString());
        Assert.NotNull(_factory.MenuItems.Find("AppUser"));
    }

    // ---- update ----

    [Fact]
    public async Task Update_Valid_Returns204AndChangesFields()
    {
        var request = NewItem("Partner", "/partners");
        request.MenuGroupId = "Home";
        request.IsActive = false;

        var response = await _client.PutAsJsonAsync(Base, request);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        var stored = _factory.MenuItems.Find("Partner")!;
        Assert.Equal("Home", stored.MenuGroupId);
        Assert.False(stored.IsActive);
        Assert.Equal("報表", stored.LabelZh);
    }

    [Fact]
    public async Task Update_KeepsOwnRoute_IsNotAConflict()
    {
        var response = await _client.PutAsJsonAsync(Base, NewItem("Partner", "/partners"));

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
    }

    [Fact]
    public async Task Update_RouteOfAnotherItem_Returns409AndChangesNothing()
    {
        var response = await _client.PutAsJsonAsync(Base, NewItem("Partner", "/courses"));

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Equal("/partners", _factory.MenuItems.Find("Partner")!.Route);
    }

    [Fact]
    public async Task Update_UnknownGroup_Returns400()
    {
        var request = NewItem("Partner", "/partners");
        request.MenuGroupId = "Nope";

        var response = await _client.PutAsJsonAsync(Base, request);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("Course", _factory.MenuItems.Find("Partner")!.MenuGroupId);
    }

    [Fact]
    public async Task Update_CannotChangeMenuItemId()
    {
        // The key comes from the body, so a "renamed" id is just an unknown item: nothing is renamed or created.
        var request = NewItem("Renamed", "/renamed");
        request.Pkid = 6;

        var response = await _client.PutAsJsonAsync(Base, request);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Null(_factory.MenuItems.Find("Renamed"));
        Assert.Equal("合作廠商", _factory.MenuItems.Find("Partner")!.LabelZh);
    }

    [Fact]
    public async Task Update_UnknownId_Returns404AndCreatesNothing()
    {
        var response = await _client.PutAsJsonAsync(Base, NewItem());

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Null(_factory.MenuItems.Find("Report"));
    }

    // ---- delete ----

    [Fact]
    public async Task Delete_WithoutGrants_Returns204AndRemovesItem()
    {
        var response = await _client.DeleteAsync($"{Base}/AppUser");

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Null(_factory.MenuItems.Find("AppUser"));
    }

    [Fact]
    public async Task Delete_WithGrants_Returns409WithGrantCountAndKeepsItem()
    {
        _factory.MenuItems.Grants.Add(new MenuItemGrant { RoleId = "Admin", MenuItemId = "Course" });

        var response = await _client.DeleteAsync($"{Base}/Course");

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        var problem = await response.Content.ReadFromJsonAsync<Microsoft.AspNetCore.Mvc.ProblemDetails>();
        Assert.Contains("2", problem!.Title);
        Assert.Contains("授權", problem.Title);
        Assert.Equal("2", problem.Extensions["grantCount"]!.ToString());
        Assert.NotNull(_factory.MenuItems.Find("Course"));
    }

    [Fact]
    public async Task Delete_Unknown_Returns404()
    {
        var response = await _client.DeleteAsync($"{Base}/Nope");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    // ---- Admin only ----

    private HttpClient UserClient()
    {
        var client = _factory.CreateAnonymousClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer",
            JwtTokenService.CreateToken(
                new AuthUser { UserId = "someone@example.com", UserName = "Someone", RoleIds = ["User"] },
                FakeSysConfigRepository.TestSymmetricSecurityKey, DateTime.UtcNow));
        return client;
    }

    [Fact]
    public async Task NonAdmin_Gets403OnEveryEndpoint_AndChangesNothing()
    {
        using var client = UserClient();

        HttpResponseMessage[] responses =
        [
            await client.GetAsync(Base),
            await client.PostAsJsonAsync($"{Base}/query", new MenuItemQuery()),
            await client.GetAsync($"{Base}/Course"),
            await client.PostAsJsonAsync(Base, NewItem()),
            await client.PutAsJsonAsync(Base, NewItem("AppUser", "/app-users")),
            await client.DeleteAsync($"{Base}/AppUser"),
        ];

        Assert.All(responses, r => Assert.Equal(HttpStatusCode.Forbidden, r.StatusCode));
        Assert.Null(_factory.MenuItems.Find("Report"));
        Assert.Equal("使用者", _factory.MenuItems.Find("AppUser")!.LabelZh);
    }

    // ---- lookup for the group filter / select ----

    [Fact]
    public async Task MenuGroupsLookup_ReturnsGroups()
    {
        var groups = await _client.GetFromJsonAsync<List<MenuGroupLookup>>("/api/lookups/menuGroups");

        Assert.NotNull(groups);
        Assert.Equal(["Home", "Admin", "Course"], groups.Select(g => g.MenuGroupId));
        Assert.Equal("系統管理", groups[1].LabelZh);
    }

    [Fact]
    public async Task MenuGroupsLookup_NonAdmin_Returns403()
    {
        using var client = UserClient();

        var response = await client.GetAsync("/api/lookups/menuGroups");

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }
}
