using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using CMS.API.Models;
using CMS.API.Security;

namespace CMS.API.Tests;

/// <summary>
/// Audit S-02: the sidebar grant is also enforced by the API. A signed-in non-Admin may call a business
/// endpoint only when one of their roles is granted its menu item; Admin always may.
/// </summary>
public class BusinessEndpointMenuGrantApiTests : IDisposable
{
    private readonly CmsApiFactory _factory = new();

    public void Dispose() => _factory.Dispose();

    private HttpClient ClientWithRoles(params string[] roles)
    {
        var token = JwtTokenService.CreateToken(
            new AuthUser { UserId = "user@example.com", UserName = "Plain User", RoleIds = [.. roles] },
            FakeSysConfigRepository.TestSymmetricSecurityKey, DateTime.UtcNow);
        var client = _factory.CreateAnonymousClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return client;
    }

    public static TheoryData<string> GrantedBusinessEndpoints => new()
    {
        "/api/courses", "/api/partners", "/api/courseGroups",
    };

    [Theory]
    [MemberData(nameof(GrantedBusinessEndpoints))]
    public async Task UserWithGrant_CanRead(string url)
    {
        using var client = ClientWithRoles("User");
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync(url)).StatusCode);
    }

    [Theory]
    [MemberData(nameof(GrantedBusinessEndpoints))]
    public async Task UserWithoutGrant_IsForbidden_OnEveryVerb(string url)
    {
        _factory.Menus.Source.Grants.Clear();
        using var client = ClientWithRoles("User");

        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync(url)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync(url + "/1")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.PostAsJsonAsync(url + "/query", new { })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.PostAsJsonAsync(url, new { })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.PutAsJsonAsync(url, new { })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.DeleteAsync(url + "/1")).StatusCode);
    }

    [Fact]
    public async Task UserWithOnlyOtherGrant_CannotCallCourses()
    {
        _factory.Menus.Source.Grants.RemoveAll(g => g.MenuItemId == "Course");
        using var client = ClientWithRoles("User");

        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync("/api/courses")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/partners")).StatusCode);
    }

    [Fact]
    public async Task PublishStatuses_AreAdminOnly_UnlessGranted()
    {
        using var user = ClientWithRoles("User");
        Assert.Equal(HttpStatusCode.Forbidden, (await user.GetAsync("/api/publishStatuses")).StatusCode);

        using var admin = _factory.CreateClient();
        Assert.Equal(HttpStatusCode.OK, (await admin.GetAsync("/api/publishStatuses")).StatusCode);
    }

    [Fact]
    public async Task Admin_CanCallEveryBusinessEndpoint()
    {
        using var admin = _factory.CreateClient();
        foreach (var url in new[] { "/api/courses", "/api/partners", "/api/courseGroups", "/api/publishStatuses" })
            Assert.Equal(HttpStatusCode.OK, (await admin.GetAsync(url)).StatusCode);
    }

    [Fact]
    public async Task InactiveMenuItem_IsNotCallable_ByNonAdmin()
    {
        _factory.Menus.ItemById("Partner").IsActive = false;
        using var client = ClientWithRoles("User");
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync("/api/partners")).StatusCode);

        using var admin = _factory.CreateClient();
        Assert.Equal(HttpStatusCode.OK, (await admin.GetAsync("/api/partners")).StatusCode);
    }

    [Fact]
    public async Task NoToken_Is401_NotForbidden()
    {
        using var anonymous = _factory.CreateAnonymousClient();
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonymous.GetAsync("/api/courses")).StatusCode);
    }

    [Fact]
    public async Task RowAudit_FollowsTheRecordsMenuGrant()
    {
        using var user = ClientWithRoles("User");
        Assert.Equal(HttpStatusCode.OK, (await user.GetAsync("/api/rowaudit?tableName=Course&pkid=1")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await user.GetAsync("/api/rowaudit?tableName=AppUser&pkid=1")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await user.GetAsync("/api/rowaudit?tableName=NoSuchTable&pkid=1")).StatusCode);

        using var admin = _factory.CreateClient();
        Assert.Equal(HttpStatusCode.OK, (await admin.GetAsync("/api/rowaudit?tableName=AppUser&pkid=1")).StatusCode);
    }

    [Fact]
    public async Task FeaturedPromoItems_FollowTheGrant()
    {
        using var user = ClientWithRoles("User");
        Assert.Equal(HttpStatusCode.OK, (await user.PostAsJsonAsync("/api/featuredPromoItems/query", new { weekOf = "2026-12-14" })).StatusCode);

        _factory.Menus.Source.Grants.RemoveAll(g => g.MenuItemId == "FeaturedPromoItem");
        Assert.Equal(HttpStatusCode.Forbidden, (await user.PostAsJsonAsync("/api/featuredPromoItems/query", new { weekOf = "2026-12-14" })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await user.GetAsync("/api/featuredPromoItems/1")).StatusCode);
    }
}
