using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using CMS.API.Models;
using CMS.API.Security;

namespace CMS.API.Tests;

/// <summary>Endpoint tests for /api/menuGroups (Admin only). Fresh factory + fake repository per test.</summary>
public class MenuGroupsApiTests : IDisposable
{
    private const string Base = "/api/menuGroups";
    private readonly CmsApiFactory _factory = new();
    private readonly HttpClient _client;

    public MenuGroupsApiTests() => _client = _factory.CreateClient();

    public void Dispose()
    {
        _client.Dispose();
        _factory.Dispose();
    }

    // ---- Admin only ----

    public static TheoryData<string, string> Endpoints => new()
    {
        { "GET", Base },
        { "POST", $"{Base}/query" },
        { "GET", $"{Base}/Home" },
        { "POST", Base },
        { "PUT", Base },
        { "DELETE", $"{Base}/Home" },
    };

    [Theory]
    [MemberData(nameof(Endpoints))]
    public async Task NonAdmin_Returns403AndChangesNothing(string method, string url)
    {
        using var client = ClientWithRoles("User");
        var body = NewRequest(method == "POST" && url == Base ? "Report" : "Home");

        var response = await client.SendAsync(new HttpRequestMessage(new HttpMethod(method), url)
        {
            Content = method is "POST" or "PUT" ? JsonContent.Create(body) : null,
        });

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        var groups = await _client.GetFromJsonAsync<List<MenuGroup>>(Base);
        Assert.NotNull(groups);
        Assert.Equal(["Home", "Admin", "Course"], groups.Select(g => g.MenuGroupId));
        Assert.Equal("首頁", groups[0].LabelZh);
    }

    // ---- list ----

    [Fact]
    public async Task GetAll_ReturnsGroupsWithItemCounts()
    {
        var groups = await _client.GetFromJsonAsync<List<MenuGroup>>(Base);

        Assert.NotNull(groups);
        Assert.Equal(["Home", "Admin", "Course"], groups.Select(g => g.MenuGroupId));
        Assert.Equal([1, 3, 3], groups.Select(g => g.ItemCount));
        var home = groups[0];
        Assert.Equal("首頁", home.LabelZh);
        Assert.Equal("pi pi-home", home.Icon);
        Assert.True(home.IsActive);
    }

    [Fact]
    public async Task Query_ByKeyword_MatchesIdOrLabels()
    {
        Assert.Equal(["Course"], (await PostQuery(new MenuGroupQuery { Keyword = "課程" })).Select(g => g.MenuGroupId));
        Assert.Equal(["Home"], (await PostQuery(new MenuGroupQuery { Keyword = "hom" })).Select(g => g.MenuGroupId));
    }

    [Fact]
    public async Task Query_ByIsActive_Filters()
    {
        var request = NewRequest("Home");
        request.IsActive = false;
        await _client.PutAsJsonAsync(Base, request);

        Assert.Equal(["Home"], (await PostQuery(new MenuGroupQuery { IsActive = false })).Select(g => g.MenuGroupId));
        Assert.Equal(["Admin", "Course"], (await PostQuery(new MenuGroupQuery { IsActive = true })).Select(g => g.MenuGroupId));
        Assert.Equal(3, (await PostQuery(new MenuGroupQuery())).Count);
    }

    // ---- view ----

    [Fact]
    public async Task GetById_ReturnsGroupWithItemsInSortOrder()
    {
        var group = await _client.GetFromJsonAsync<MenuGroup>($"{Base}/Admin");

        Assert.Equal("系統管理", group!.LabelZh);
        Assert.Equal(3, group.ItemCount);
        Assert.Equal(["AppUser", "AppRole", "PublishStatus"], group.Items.Select(i => i.MenuItemId));
        Assert.Equal("/app-users", group.Items[0].Route);
    }

    [Fact]
    public async Task GetById_CountsInactiveItemsToo()
    {
        _factory.MenuGroups.Items.Add(("Home", FakeMenuGroupRepository.Item("Old", "舊", "/old", "pi pi-box", 20, isActive: false)));

        var group = await _client.GetFromJsonAsync<MenuGroup>($"{Base}/Home");

        Assert.Equal(2, group!.ItemCount);
        Assert.False(group.Items.Single(i => i.MenuItemId == "Old").IsActive);
    }

    [Fact]
    public async Task GetById_Unknown_Returns404()
    {
        var response = await _client.GetAsync($"{Base}/NoSuchGroup");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    // ---- add ----

    [Fact]
    public async Task Create_ReturnsCreatedWithLocation()
    {
        var response = await _client.PostAsJsonAsync(Base, NewRequest("Report"));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.EndsWith($"{Base}/Report", response.Headers.Location?.ToString(), StringComparison.OrdinalIgnoreCase);
        var created = await response.Content.ReadFromJsonAsync<MenuGroup>();
        Assert.Equal("報表", created!.LabelZh);
        Assert.Equal(0, created.ItemCount);
        Assert.True(created.Pkid > 0);

        var fetched = await _client.GetFromJsonAsync<MenuGroup>($"{Base}/Report");
        Assert.Equal("pi pi-chart-bar", fetched!.Icon);
        Assert.Equal(40, fetched.SortOrder);
    }

    [Fact]
    public async Task Create_TrimsLabels_AndStoresEmptyIconAsNull()
    {
        var request = NewRequest("Report");
        request.LabelZh = "  報表  ";
        request.Icon = "  ";

        var created = await (await _client.PostAsJsonAsync(Base, request)).Content.ReadFromJsonAsync<MenuGroup>();

        Assert.Equal("報表", created!.LabelZh);
        Assert.Null(created.Icon);
    }

    [Fact]
    public async Task Create_DuplicateMenuGroupId_Returns409()
    {
        var response = await _client.PostAsJsonAsync(Base, NewRequest("admin"));

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
    }

    [Theory]
    [InlineData("", "報表", "Report")]
    [InlineData("Report", "", "Report")]
    [InlineData("Report", "報表", "")]
    [InlineData("Report", "   ", "Report")]
    public async Task Create_MissingRequiredFields_Returns400(string id, string labelZh, string labelEn)
    {
        var request = NewRequest(id);
        request.LabelZh = labelZh;
        request.LabelEn = labelEn;

        var response = await _client.PostAsJsonAsync(Base, request);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Theory]
    [InlineData(51, 100, 100, 100)]
    [InlineData(50, 101, 100, 100)]
    [InlineData(50, 100, 101, 100)]
    [InlineData(50, 100, 100, 101)]
    public async Task Create_TooLong_Returns400(int idLen, int zhLen, int enLen, int iconLen)
    {
        var request = new MenuGroupRequest
        {
            MenuGroupId = new string('g', idLen), LabelZh = new string('中', zhLen),
            LabelEn = new string('e', enLen), Icon = new string('i', iconLen),
        };

        var response = await _client.PostAsJsonAsync(Base, request);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Create_AtMaxLengths_Succeeds()
    {
        var request = new MenuGroupRequest
        {
            MenuGroupId = new string('g', 50), LabelZh = new string('中', 100),
            LabelEn = new string('e', 100), Icon = new string('i', 100),
        };

        var response = await _client.PostAsJsonAsync(Base, request);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
    }

    // ---- edit ----

    [Fact]
    public async Task Update_ChangesFields()
    {
        var request = new MenuGroupRequest
        {
            Pkid = 1, MenuGroupId = "Home", LabelZh = "首頁二", LabelEn = "Start", Icon = "pi pi-star",
            SortOrder = 5, IsActive = false,
        };

        var response = await _client.PutAsJsonAsync(Base, request);
        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);

        var updated = await _client.GetFromJsonAsync<MenuGroup>($"{Base}/Home");
        Assert.Equal("首頁二", updated!.LabelZh);
        Assert.Equal("Start", updated.LabelEn);
        Assert.Equal("pi pi-star", updated.Icon);
        Assert.Equal(5, updated.SortOrder);
        Assert.False(updated.IsActive);
        Assert.Equal(1, updated.ItemCount);
    }

    [Fact]
    public async Task Update_CannotChangeMenuGroupId()
    {
        // The key comes from the body, so a "renamed" id is just an unknown group.
        var request = NewRequest("Renamed");
        request.Pkid = 1;

        var response = await _client.PutAsJsonAsync(Base, request);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        var groups = await _client.GetFromJsonAsync<List<MenuGroup>>(Base);
        Assert.NotNull(groups);
        Assert.Equal(["Home", "Admin", "Course"], groups.Select(g => g.MenuGroupId));
        Assert.Equal("首頁", groups[0].LabelZh);
    }

    [Fact]
    public async Task Update_MissingLabel_Returns400()
    {
        var request = NewRequest("Home");
        request.LabelEn = "";

        var response = await _client.PutAsJsonAsync(Base, request);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    // ---- delete ----

    [Fact]
    public async Task Delete_EmptyGroup_RemovesIt()
    {
        await _client.PostAsJsonAsync(Base, NewRequest("Report"));

        var response = await _client.DeleteAsync($"{Base}/Report");
        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);

        var after = await _client.GetAsync($"{Base}/Report");
        Assert.Equal(HttpStatusCode.NotFound, after.StatusCode);
    }

    [Fact]
    public async Task Delete_WithItems_Returns409WithCountAndKeepsGroup()
    {
        var response = await _client.DeleteAsync($"{Base}/Admin");

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        var problem = await response.Content.ReadFromJsonAsync<ProblemBody>();
        Assert.Contains("使用中", problem!.Title);
        Assert.Contains("3", problem.Title);
        Assert.Equal(3, problem.ItemCount);
        Assert.Equal(HttpStatusCode.OK, (await _client.GetAsync($"{Base}/Admin")).StatusCode);
    }

    [Fact]
    public async Task Delete_WithOnlyInactiveItems_StillReturns409()
    {
        await _client.PostAsJsonAsync(Base, NewRequest("Report"));
        _factory.MenuGroups.Items.Add(("Report", FakeMenuGroupRepository.Item("Old", "舊", "/old", "pi pi-box", 10, isActive: false)));

        var response = await _client.DeleteAsync($"{Base}/Report");

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
    }

    [Fact]
    public async Task Delete_ItemAddedConcurrently_Returns409WithCountAndKeepsGroup()
    {
        await _client.PostAsJsonAsync(Base, NewRequest("Report"));
        _factory.MenuGroups.BeforeNextWrite(() =>
            _factory.MenuGroups.Items.Add(("Report", FakeMenuGroupRepository.Item("Late", "晚到", "/late", "pi pi-box", 10))));

        var response = await _client.DeleteAsync($"{Base}/Report");

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        var problem = await response.Content.ReadFromJsonAsync<ProblemBody>();
        Assert.Contains("使用中", problem!.Title);
        Assert.Equal(1, problem.ItemCount);
        Assert.Equal(HttpStatusCode.OK, (await _client.GetAsync($"{Base}/Report")).StatusCode);
    }

    [Fact]
    public async Task Delete_Unknown_Returns404()
    {
        var response = await _client.DeleteAsync($"{Base}/NoSuchGroup");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    private async Task<List<MenuGroup>> PostQuery(MenuGroupQuery query)
    {
        var response = await _client.PostAsJsonAsync($"{Base}/query", query);
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<List<MenuGroup>>())!;
    }

    private sealed class ProblemBody
    {
        public string Title { get; set; } = "";
        public int ItemCount { get; set; }
    }

    private static MenuGroupRequest NewRequest(string id) => new()
    {
        MenuGroupId = id, LabelZh = "報表", LabelEn = "Report", Icon = "pi pi-chart-bar", SortOrder = 40, IsActive = true,
    };

    private HttpClient ClientWithRoles(params string[] roles)
    {
        var client = _factory.CreateAnonymousClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer",
            JwtTokenService.CreateToken(
                new AuthUser { UserId = "someone@example.com", UserName = "Someone", RoleIds = [.. roles] },
                FakeSysConfigRepository.TestSymmetricSecurityKey, DateTime.UtcNow));
        return client;
    }
}
