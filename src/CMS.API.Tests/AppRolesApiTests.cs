using System.Net;
using System.Net.Http.Json;
using CMS.API.Models;

namespace CMS.API.Tests;

/// <summary>
/// Endpoint tests for /api/appRoles. Each test gets a fresh factory (and therefore
/// a fresh in-memory repository), so tests can mutate data independently.
/// </summary>
public class AppRolesApiTests : IDisposable
{
    private readonly CmsApiFactory _factory = new();
    private readonly HttpClient _client;

    public AppRolesApiTests() => _client = _factory.CreateClient();

    public void Dispose()
    {
        _client.Dispose();
        _factory.Dispose();
    }

    // ---- list / filter ----

    [Fact]
    public async Task GetAll_ReturnsAllRoles()
    {
        var roles = await _client.GetFromJsonAsync<List<AppRole>>("/api/appRoles");

        Assert.NotNull(roles);
        Assert.Equal(["Admin", "User"], roles.Select(r => r.RoleId).Order());
    }

    [Fact]
    public async Task GetAll_IncludesUserCount()
    {
        var roles = await _client.GetFromJsonAsync<List<AppRole>>("/api/appRoles");

        Assert.Equal(1, roles!.Single(r => r.RoleId == "Admin").UserCount);
        Assert.Equal(2, roles!.Single(r => r.RoleId == "User").UserCount);
    }

    [Fact]
    public async Task Query_ByKeyword_MatchesNameOrDescription()
    {
        var byName = await PostQuery(new AppRoleQuery { Keyword = "administ" });
        Assert.Equal(["Admin"], byName.Select(r => r.RoleId));

        var byDescription = await PostQuery(new AppRoleQuery { Keyword = "一般" });
        Assert.Equal(["User"], byDescription.Select(r => r.RoleId));
    }

    [Fact]
    public async Task Query_ByPermissionLevelRange_Filters()
    {
        var result = await PostQuery(new AppRoleQuery { PermissionLevelMin = 50, PermissionLevelMax = 200 });

        Assert.Equal(["User"], result.Select(r => r.RoleId));
    }

    [Fact]
    public async Task Query_ByUserId_ReturnsRolesAssignedToUser()
    {
        var result = await PostQuery(new AppRoleQuery { UserId = "helen" });

        Assert.Equal(["Admin"], result.Select(r => r.RoleId));
    }

    [Fact]
    public async Task Query_EmptyFilter_ReturnsAll()
    {
        var result = await PostQuery(new AppRoleQuery());

        Assert.Equal(2, result.Count);
    }

    // ---- view ----

    [Fact]
    public async Task GetById_ReturnsRoleWithUsers()
    {
        var role = await _client.GetFromJsonAsync<AppRole>("/api/appRoles/User");

        Assert.NotNull(role);
        Assert.Equal("User", role.RoleName);
        Assert.Equal(100, role.PermissionLevel);
        Assert.Equal(["jenny", "miles"], role.Users.Select(u => u.UserId).Order());
    }

    [Fact]
    public async Task GetById_Unknown_Returns404()
    {
        var response = await _client.GetAsync("/api/appRoles/NoSuchRole");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task GetById_EncodedStringKey_IsRouted()
    {
        await _client.PostAsJsonAsync("/api/appRoles", NewRequest("Sales Team"));

        var response = await _client.GetAsync($"/api/appRoles/{Uri.EscapeDataString("Sales Team")}");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    // ---- add ----

    [Fact]
    public async Task Create_ReturnsCreatedWithLocation()
    {
        var response = await _client.PostAsJsonAsync("/api/appRoles", NewRequest("Editor", ["helen", "miles"]));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.EndsWith("/api/appRoles/Editor", response.Headers.Location?.ToString(), StringComparison.OrdinalIgnoreCase);

        var created = await response.Content.ReadFromJsonAsync<AppRole>();
        Assert.Equal("Editor", created!.RoleId);
        Assert.Equal(2, created.UserCount);

        var fetched = await _client.GetFromJsonAsync<AppRole>("/api/appRoles/Editor");
        Assert.Equal(["helen", "miles"], fetched!.Users.Select(u => u.UserId).Order());
    }

    [Fact]
    public async Task Create_DuplicateRoleId_Returns409()
    {
        var response = await _client.PostAsJsonAsync("/api/appRoles", NewRequest("Admin"));

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
    }

    [Theory]
    [InlineData("", "Name")]
    [InlineData("Editor", "")]
    public async Task Create_MissingRequiredFields_Returns400(string roleId, string roleName)
    {
        var request = NewRequest(roleId);
        request.RoleName = roleName;

        var response = await _client.PostAsJsonAsync("/api/appRoles", request);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    // ---- edit ----

    [Fact]
    public async Task Update_ChangesFieldsAndUsers()
    {
        var request = new AppRoleRequest
        {
            Pkid = 2, RoleId = "User", RoleName = "Member", PermissionLevel = 50,
            Description = "updated", UserIds = ["helen"],
        };

        var response = await _client.PutAsJsonAsync("/api/appRoles", request);
        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);

        var updated = await _client.GetFromJsonAsync<AppRole>("/api/appRoles/User");
        Assert.Equal("Member", updated!.RoleName);
        Assert.Equal(50, updated.PermissionLevel);
        Assert.Equal("updated", updated.Description);
        Assert.Equal(["helen"], updated.Users.Select(u => u.UserId));
    }

    [Fact]
    public async Task Update_Unknown_Returns404()
    {
        var response = await _client.PutAsJsonAsync("/api/appRoles", NewRequest("NoSuchRole"));

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    // ---- delete ----

    [Fact]
    public async Task Delete_RemovesRole()
    {
        var response = await _client.DeleteAsync("/api/appRoles/User");
        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);

        var after = await _client.GetAsync("/api/appRoles/User");
        Assert.Equal(HttpStatusCode.NotFound, after.StatusCode);
    }

    [Fact]
    public async Task Delete_AlsoRemovesTheRolesMenuGrants()
    {
        var response = await _client.DeleteAsync("/api/appRoles/User");
        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);

        // Re-creating the role must not resurrect the old grants.
        await _client.PostAsJsonAsync("/api/appRoles", NewRequest("User"));
        var grants = await _client.GetFromJsonAsync<MenuAuthorization>("/api/menuAuthorization/User");
        Assert.Empty(grants!.MenuItemIds);
        Assert.DoesNotContain(_factory.Menus.Source.Grants, g => g.RoleId == "User");
    }

    [Fact]
    public async Task GetById_IncludesMenuItemCount()
    {
        var user = await _client.GetFromJsonAsync<AppRole>("/api/appRoles/User");
        Assert.Equal(4, user!.MenuItemCount);

        await _client.PutAsJsonAsync("/api/menuAuthorization/User",
            new MenuAuthorizationRequest { MenuItemIds = ["AppUser"] });

        var updated = await _client.GetFromJsonAsync<AppRole>("/api/appRoles/User");
        Assert.Equal(1, updated!.MenuItemCount);
    }

    [Fact]
    public async Task Delete_Unknown_Returns404()
    {
        var response = await _client.DeleteAsync("/api/appRoles/NoSuchRole");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    // ---- lookups ----

    [Fact]
    public async Task Lookups_AppUsers_ReturnsSlimList()
    {
        var users = await _client.GetFromJsonAsync<List<AppUserLookup>>("/api/lookups/appUsers");

        Assert.Equal(3, users!.Count);
    }

    private async Task<List<AppRole>> PostQuery(AppRoleQuery query)
    {
        var response = await _client.PostAsJsonAsync("/api/appRoles/query", query);
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<List<AppRole>>())!;
    }

    private static AppRoleRequest NewRequest(string roleId, List<string>? userIds = null) => new()
    {
        RoleId = roleId, RoleName = $"{roleId} role", PermissionLevel = 10,
        Description = "test", UserIds = userIds ?? [],
    };
}
