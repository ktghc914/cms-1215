using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using CMS.API.Models;
using CMS.API.Security;

namespace CMS.API.Tests;

/// <summary>
/// Audit S-01: /api/appUsers and /api/appRoles manage identities and roles, so only Admin may call them.
/// A signed-in non-Admin must not be able to grant themselves the Admin role.
/// </summary>
public class UserAndRoleAdminOnlyApiTests : IDisposable
{
    private readonly CmsApiFactory _factory = new();

    public void Dispose() => _factory.Dispose();

    private HttpClient NonAdminClient()
    {
        var token = JwtTokenService.CreateToken(
            new AuthUser { UserId = "user@example.com", UserName = "Plain User", RoleIds = ["User"] },
            FakeSysConfigRepository.TestSymmetricSecurityKey, DateTime.UtcNow);
        var client = _factory.CreateAnonymousClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return client;
    }

    private static readonly AppUserRequest SelfPromotion = new()
    {
        UserId = "user@example.com",
        UserName = "Plain User",
        RoleIds = ["Admin"],
    };

    private static readonly AppRoleRequest SomeRole = new() { RoleId = "Evil", RoleName = "Evil" };

    [Fact]
    public async Task NonAdmin_CannotPromoteSelfToAdmin()
    {
        using var client = NonAdminClient();
        var response = await client.PutAsJsonAsync("/api/appUsers", SelfPromotion);
        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task NonAdmin_AppUsers_AllActionsForbidden()
    {
        using var client = NonAdminClient();
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync("/api/appUsers")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync("/api/appUsers/admin@example.com")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.PostAsJsonAsync("/api/appUsers/query", new AppUserQuery())).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.PostAsJsonAsync("/api/appUsers", SelfPromotion)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.DeleteAsync("/api/appUsers/admin@example.com")).StatusCode);
    }

    [Fact]
    public async Task NonAdmin_AppRoles_AllActionsForbidden()
    {
        using var client = NonAdminClient();
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync("/api/appRoles")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync("/api/appRoles/Admin")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.PostAsJsonAsync("/api/appRoles/query", new AppRoleQuery())).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.PostAsJsonAsync("/api/appRoles", SomeRole)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.PutAsJsonAsync("/api/appRoles", SomeRole)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.DeleteAsync("/api/appRoles/Admin")).StatusCode);
    }

    [Fact]
    public async Task Admin_CanStillListUsersAndRoles()
    {
        using var client = _factory.CreateClient();
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/appUsers")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/appRoles")).StatusCode);
    }
}
