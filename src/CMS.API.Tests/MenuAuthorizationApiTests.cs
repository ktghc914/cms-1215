using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using CMS.API.Models;
using CMS.API.Security;

namespace CMS.API.Tests;

/// <summary>
/// GET / PUT /api/menuAuthorization/{roleId}: which menu items a role may see (Admin only).
/// The fake menu starts as seeded (User granted FeaturedPromoItem, Course, Partner, CourseGroup).
/// </summary>
public class MenuAuthorizationApiTests : IDisposable
{
    private const string Base = "/api/menuAuthorization";

    private readonly CmsApiFactory _factory = new();
    private readonly HttpClient _client;

    public MenuAuthorizationApiTests() => _client = _factory.CreateClient();

    public void Dispose()
    {
        _client.Dispose();
        _factory.Dispose();
    }

    private HttpClient ClientWithRoles(params string[] roles)
    {
        var client = _factory.CreateAnonymousClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer",
            JwtTokenService.CreateToken(
                new AuthUser { UserId = "someone@example.com", UserName = "Someone", RoleIds = [.. roles] },
                FakeSysConfigRepository.TestSymmetricSecurityKey, DateTime.UtcNow));
        return client;
    }

    private Task<HttpResponseMessage> Put(string roleId, params string[] itemIds) =>
        _client.PutAsJsonAsync($"{Base}/{roleId}", new MenuAuthorizationRequest { MenuItemIds = [.. itemIds] });

    private async Task<MenuAuthorization> Get(string roleId) =>
        (await _client.GetFromJsonAsync<MenuAuthorization>($"{Base}/{roleId}"))!;

    // ---- GET ----

    [Fact]
    public async Task Get_ReturnsFullTreeAndTheRolesGrants()
    {
        var auth = await Get("User");

        Assert.Equal("User", auth.RoleId);
        Assert.Equal(["Home", "Admin", "Course"], auth.Groups.Select(g => g.MenuGroupId));
        Assert.Equal(["AppUser", "AppRole", "PublishStatus"],
            auth.Groups.Single(g => g.MenuGroupId == "Admin").Items.Select(i => i.MenuItemId));
        Assert.Equal(["Course", "CourseGroup", "FeaturedPromoItem", "Partner"], auth.MenuItemIds);
    }

    [Fact]
    public async Task Get_IncludesInactiveGroupsAndItems_Flagged()
    {
        _factory.Menus.Group("Admin").IsActive = false;
        _factory.Menus.ItemById("Partner").IsActive = false;

        var auth = await Get("User");

        var admin = auth.Groups.Single(g => g.MenuGroupId == "Admin");
        Assert.False(admin.IsActive);
        Assert.Equal(3, admin.Items.Count);
        var partner = auth.Groups.Single(g => g.MenuGroupId == "Course").Items.Single(i => i.MenuItemId == "Partner");
        Assert.False(partner.IsActive);
        Assert.True(auth.Groups.Single(g => g.MenuGroupId == "Home").IsActive);
    }

    // ---- PUT ----

    [Fact]
    public async Task Put_ReplacesTheWholeSet()
    {
        var response = await Put("User", "AppUser", "Course");
        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);

        Assert.Equal(["AppUser", "Course"], (await Get("User")).MenuItemIds);
    }

    [Fact]
    public async Task Put_EmptySet_RemovesEveryGrant()
    {
        Assert.Equal(HttpStatusCode.NoContent, (await Put("User")).StatusCode);

        Assert.Empty((await Get("User")).MenuItemIds);
    }

    [Fact]
    public async Task Put_ChangesWhatTheRoleSeesInItsMenu()
    {
        await Put("User", "AppUser");

        using var user = ClientWithRoles("User");
        var menu = await user.GetFromJsonAsync<List<MyMenuGroup>>("/api/menu/mine");
        Assert.Equal(["AppUser"], menu!.SelectMany(g => g.Items).Select(i => i.MenuItemId));
    }

    // ---- rejected requests ----

    [Fact]
    public async Task Admin_Returns400()
    {
        Assert.Equal(HttpStatusCode.BadRequest, (await _client.GetAsync($"{Base}/Admin")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Put("Admin", "AppUser")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Put("admin", "AppUser")).StatusCode);
        Assert.DoesNotContain(_factory.Menus.Source.Grants, g => g.RoleId.Equals("Admin", StringComparison.OrdinalIgnoreCase));
    }

    [Fact]
    public async Task UnknownRole_Returns404()
    {
        Assert.Equal(HttpStatusCode.NotFound, (await _client.GetAsync($"{Base}/NoSuchRole")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await Put("NoSuchRole", "AppUser")).StatusCode);
    }

    [Fact]
    public async Task UnknownItem_Returns400_AndChangesNothing()
    {
        var response = await Put("User", "AppUser", "NoSuchItem");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Contains("NoSuchItem", await response.Content.ReadAsStringAsync());
        Assert.Equal(["Course", "CourseGroup", "FeaturedPromoItem", "Partner"], (await Get("User")).MenuItemIds);
    }

    [Fact]
    public async Task NonAdmin_Returns403_AndChangesNothing()
    {
        using var user = ClientWithRoles("User");

        Assert.Equal(HttpStatusCode.Forbidden, (await user.GetAsync($"{Base}/User")).StatusCode);
        var put = await user.PutAsJsonAsync($"{Base}/User", new MenuAuthorizationRequest { MenuItemIds = ["AppUser"] });
        Assert.Equal(HttpStatusCode.Forbidden, put.StatusCode);

        Assert.Equal(["Course", "CourseGroup", "FeaturedPromoItem", "Partner"], (await Get("User")).MenuItemIds);
    }
}
