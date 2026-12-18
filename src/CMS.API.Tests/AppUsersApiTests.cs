using System.Net;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using CMS.API.Models;
using CMS.API.Security;

namespace CMS.API.Tests;

/// <summary>
/// Endpoint tests for /api/appUsers. Each test gets a fresh factory (and therefore
/// fresh in-memory repositories), so tests can mutate data independently.
/// </summary>
public class AppUsersApiTests : IDisposable
{
    private readonly CmsApiFactory _factory = new();
    private readonly HttpClient _client;

    public AppUsersApiTests() => _client = _factory.CreateClient();

    public void Dispose()
    {
        _client.Dispose();
        _factory.Dispose();
    }

    // ---- list / filter ----

    [Fact]
    public async Task GetAll_ReturnsUsersNewestFirst_WithRoleCount()
    {
        var users = await _client.GetFromJsonAsync<List<AppUser>>("/api/appUsers");

        Assert.Equal(["jenny_tsao@example.com", "helen@example.com", "admin@example.com"], users!.Select(u => u.UserId));
        Assert.Equal(2, users!.Single(u => u.UserId == "helen@example.com").RoleCount);
    }

    [Fact]
    public async Task GetAll_NeverExposesPasswordHash()
    {
        var json = await _client.GetStringAsync("/api/appUsers");

        Assert.DoesNotContain("password" + "Hash", json, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain(FakeAppUserRepository.SeedHash, json);
    }

    [Fact]
    public async Task Query_ByKeyword_MatchesUserIdOrName()
    {
        var byName = await PostQuery(new AppUserQuery { Keyword = "helen" });
        Assert.Equal(["helen@example.com"], byName.Select(u => u.UserId));

        var byId = await PostQuery(new AppUserQuery { Keyword = "admin@" });
        Assert.Equal(["admin@example.com"], byId.Select(u => u.UserId));
    }

    [Fact]
    public async Task Query_ByIsActive_Filters()
    {
        var inactive = await PostQuery(new AppUserQuery { IsActive = false });
        Assert.Equal(["jenny_tsao@example.com"], inactive.Select(u => u.UserId));

        var active = await PostQuery(new AppUserQuery { IsActive = true });
        Assert.Equal(2, active.Count);
    }

    [Fact]
    public async Task Query_ByRoleId_ReturnsUsersWithThatRole()
    {
        var result = await PostQuery(new AppUserQuery { RoleId = "User" });

        Assert.Equal(["helen@example.com"], result.Select(u => u.UserId));
    }

    [Fact]
    public async Task Query_ByPasswordUpdatedRange_IsInclusiveOfWholeDays()
    {
        var result = await PostQuery(new AppUserQuery
        {
            PasswordUpdatedFrom = new DateOnly(2026, 3, 10),
            PasswordUpdatedTo = new DateOnly(2026, 3, 10),
        });
        Assert.Equal(["helen@example.com"], result.Select(u => u.UserId));

        var from = await PostQuery(new AppUserQuery { PasswordUpdatedFrom = new DateOnly(2026, 3, 11) });
        Assert.Equal(["jenny_tsao@example.com"], from.Select(u => u.UserId));
    }

    [Fact]
    public async Task Query_EmptyFilter_ReturnsAll()
    {
        var result = await PostQuery(new AppUserQuery());

        Assert.Equal(3, result.Count);
    }

    // ---- view ----

    [Fact]
    public async Task GetById_ReturnsUserWithRoles()
    {
        var user = await _client.GetFromJsonAsync<AppUser>(
            $"/api/appUsers/{Uri.EscapeDataString("helen@example.com")}");

        Assert.NotNull(user);
        Assert.Equal("Helen", user.UserName);
        Assert.Equal(["Admin", "User"], user.Roles.Select(r => r.RoleId).Order());
    }

    [Fact]
    public async Task GetById_DoesNotExposePasswordHash()
    {
        var json = JsonNode.Parse(await _client.GetStringAsync("/api/appUsers/admin@example.com"))!.AsObject();

        Assert.DoesNotContain(json, p => p.Key.Contains("hash", StringComparison.OrdinalIgnoreCase));
    }

    [Fact]
    public async Task GetById_Unknown_Returns404()
    {
        var response = await _client.GetAsync("/api/appUsers/nobody@example.com");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    // ---- add ----

    [Fact]
    public async Task Create_ReturnsCreatedWithLocationAndRoles()
    {
        var response = await _client.PostAsJsonAsync("/api/appUsers", NewRequest("miles@example.com", ["User"]));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.EndsWith("/api/appUsers/miles@example.com", Uri.UnescapeDataString(response.Headers.Location!.ToString()),
            StringComparison.OrdinalIgnoreCase);

        var created = await response.Content.ReadFromJsonAsync<AppUser>();
        Assert.Equal("miles@example.com", created!.UserId);
        Assert.Equal(1, created.RoleCount);
        Assert.Equal(["User"], created.Roles.Select(r => r.RoleId));
    }

    [Fact]
    public async Task Create_HashesTheReturnedOneTimePassword_AndLeavesPasswordUpdatedTimeNull()
    {
        var response = await _client.PostAsJsonAsync("/api/appUsers", NewRequest("miles@example.com"));
        var initial = (await response.Content.ReadFromJsonAsync<AppUserCreated>())!.InitialPassword;

        var hash = _factory.AppUsers.HashOf("miles@example.com");
        Assert.True(PasswordPolicy.IsComplexEnough(initial));
        Assert.NotEqual(FakeSysConfigRepository.TestDefaultPassword, initial);
        Assert.True(PasswordHasher.Verify(initial, hash));
        Assert.StartsWith("pbkdf2-sha256$", hash);
        Assert.Null(_factory.AppUsers.PasswordUpdatedTimeOf("miles@example.com"));
    }

    [Fact]
    public async Task Create_IgnoresPasswordFieldsInTheBody()
    {
        var body = new
        {
            userId = "miles@example.com", userName = "Miles", isActive = true, roleIds = Array.Empty<string>(),
            passwordHash = "attacker-chosen", password = "attacker-chosen",
            passwordUpdatedTime = "2030-01-01T00:00:00",
        };

        var response = await _client.PostAsJsonAsync("/api/appUsers", body);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var initial = (await response.Content.ReadFromJsonAsync<AppUserCreated>())!.InitialPassword;
        Assert.True(PasswordHasher.Verify(initial, _factory.AppUsers.HashOf("miles@example.com")));
        Assert.False(PasswordHasher.Verify("attacker-chosen", _factory.AppUsers.HashOf("miles@example.com")));
        Assert.Null(_factory.AppUsers.PasswordUpdatedTimeOf("miles@example.com"));
        Assert.DoesNotContain("attacker", await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Create_TrimsUserIdAndName()
    {
        var request = NewRequest("  miles@example.com  ");
        request.UserName = "  Miles  ";

        var response = await _client.PostAsJsonAsync("/api/appUsers", request);

        var created = await response.Content.ReadFromJsonAsync<AppUser>();
        Assert.Equal("miles@example.com", created!.UserId);
        Assert.Equal("Miles", created.UserName);
    }

    [Fact]
    public async Task Create_DuplicateUserId_Returns409_CaseInsensitive()
    {
        var response = await _client.PostAsJsonAsync("/api/appUsers", NewRequest("ADMIN@example.com"));

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
    }

    [Fact]
    public async Task Create_NeedsNoConfiguredDefaultPassword()
    {
        _factory.SysConfig.DefaultPassword = null;

        var response = await _client.PostAsJsonAsync("/api/appUsers", NewRequest("miles@example.com"));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.NotNull(_factory.AppUsers.HashOf("miles@example.com"));
    }

    [Theory]
    [InlineData("", "Name")]
    [InlineData("   ", "Name")]
    [InlineData("not-an-email", "Name")]
    [InlineData("miles@example.com", "")]
    [InlineData("miles@example.com", "   ")]
    public async Task Create_InvalidFields_Returns400(string userId, string userName)
    {
        var request = NewRequest(userId);
        request.UserName = userName;

        var response = await _client.PostAsJsonAsync("/api/appUsers", request);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    // ---- edit ----

    [Fact]
    public async Task Update_ChangesFieldsAndRoles_ButNotThePassword()
    {
        var request = new AppUserRequest
        {
            Pkid = 2, UserId = "helen@example.com", UserName = "Helen Wu", IsActive = false, RoleIds = ["User"],
        };

        var response = await _client.PutAsJsonAsync("/api/appUsers", request);
        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);

        var updated = await _client.GetFromJsonAsync<AppUser>("/api/appUsers/helen@example.com");
        Assert.Equal("Helen Wu", updated!.UserName);
        Assert.False(updated.IsActive);
        Assert.Equal(["User"], updated.Roles.Select(r => r.RoleId));
        Assert.Equal(FakeAppUserRepository.SeedHash, _factory.AppUsers.HashOf("helen@example.com"));
        Assert.Equal(new DateTime(2026, 3, 10, 15, 30, 0), updated.PasswordUpdatedTime);
    }

    [Fact]
    public async Task Update_ClearsRoles()
    {
        var request = NewRequest("admin@example.com");

        await _client.PutAsJsonAsync("/api/appUsers", request);

        var updated = await _client.GetFromJsonAsync<AppUser>("/api/appUsers/admin@example.com");
        Assert.Empty(updated!.Roles);
    }

    [Fact]
    public async Task Update_Unknown_Returns404()
    {
        var response = await _client.PutAsJsonAsync("/api/appUsers", NewRequest("nobody@example.com"));

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task Update_BlankName_Returns400()
    {
        var request = NewRequest("admin@example.com");
        request.UserName = " ";

        var response = await _client.PutAsJsonAsync("/api/appUsers", request);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    // ---- delete ----

    [Fact]
    public async Task Delete_RemovesUserEvenWithRoles()
    {
        var response = await _client.DeleteAsync("/api/appUsers/helen@example.com");
        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);

        var after = await _client.GetAsync("/api/appUsers/helen@example.com");
        Assert.Equal(HttpStatusCode.NotFound, after.StatusCode);
        Assert.Empty(await PostQuery(new AppUserQuery { Keyword = "helen" }));
    }

    [Fact]
    public async Task Delete_Unknown_Returns404()
    {
        var response = await _client.DeleteAsync("/api/appUsers/nobody@example.com");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    // ---- lookups ----

    [Fact]
    public async Task Lookups_AppRoles_ReturnsSlimList()
    {
        var roles = await _client.GetFromJsonAsync<List<AppRoleLookup>>("/api/lookups/appRoles");

        Assert.Equal(["Admin", "User"], roles!.Select(r => r.RoleId));
        Assert.Equal("Administrator", roles![0].RoleName);
    }

    private async Task<List<AppUser>> PostQuery(AppUserQuery query)
    {
        var response = await _client.PostAsJsonAsync("/api/appUsers/query", query);
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<List<AppUser>>())!;
    }

    private static AppUserRequest NewRequest(string userId, List<string>? roleIds = null) => new()
    {
        UserId = userId, UserName = "Test user", IsActive = true, RoleIds = roleIds ?? [],
    };
}
