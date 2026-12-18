using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using CMS.API.Models;
using CMS.API.Security;

namespace CMS.API.Tests;

/// <summary>GET / PUT /api/Auth/profile: the signed-in user reads and renames only themselves.</summary>
public class ProfileApiTests : IDisposable
{
    private const string Url = "/api/Auth/profile";
    private const string AdminId = "admin@example.com";     // CmsApiFactory.TestUser
    private const string OtherId = "noroles@example.com";

    private readonly CmsApiFactory _factory = new();
    private readonly HttpClient _client;

    // Signed in as CmsApiFactory.TestUser (admin@example.com).
    public ProfileApiTests() => _client = _factory.CreateClient();

    public void Dispose()
    {
        _client.Dispose();
        _factory.Dispose();
    }

    private HttpClient ClientFor(string userId, string userName)
    {
        var client = _factory.CreateAnonymousClient();
        var token = JwtTokenService.CreateToken(
            new AuthUser { UserId = userId, UserName = userName },
            FakeSysConfigRepository.TestSymmetricSecurityKey, DateTime.UtcNow);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return client;
    }

    private Task<HttpResponseMessage> PutJson(string json, HttpClient? client = null) =>
        (client ?? _client).PutAsync(Url, new StringContent(json, Encoding.UTF8, "application/json"));

    // ---- GET ----

    [Fact]
    public async Task Get_ReturnsTheJwtUsersProfileWithRoles()
    {
        var response = await _client.GetAsync(Url);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<ProfileResponse>();
        Assert.Equal(AdminId, body!.UserId);
        Assert.Equal("Admin User", body.UserName);
        Assert.Equal(["Admin", "User"], body.RoleIds);
    }

    [Fact]
    public async Task Get_OtherUsersToken_ReturnsThatUser()
    {
        using var client = ClientFor(OtherId, "No Roles");

        var body = await (await client.GetAsync(Url)).Content.ReadFromJsonAsync<ProfileResponse>();

        Assert.Equal(OtherId, body!.UserId);
        Assert.Empty(body.RoleIds);
    }

    [Fact]
    public async Task Get_NeverContainsPasswordHash()
    {
        var json = await (await _client.GetAsync(Url)).Content.ReadAsStringAsync();

        Assert.DoesNotContain("passwordHash", json, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain(PasswordHasher.Sha256Hex(FakeAuthRepository.Password), json, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task Get_UserNoLongerExists_Returns401()
    {
        using var client = ClientFor("deleted@example.com", "Gone");

        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync(Url)).StatusCode);
    }

    // ---- PUT ----

    [Fact]
    public async Task Put_UpdatesUserNameForTheJwtUser()
    {
        var response = await _client.PutAsJsonAsync(Url, new { userName = "管理員 Renamed" });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<ProfileResponse>();
        Assert.Equal(AdminId, body!.UserId);
        Assert.Equal("管理員 Renamed", body.UserName);
        Assert.Equal("管理員 Renamed", _factory.Auth.UserNameOf(AdminId));
        Assert.Equal("No Roles", _factory.Auth.UserNameOf(OtherId));
    }

    [Fact]
    public async Task Put_TrimsUserName()
    {
        var body = await (await _client.PutAsJsonAsync(Url, new { userName = "  Padded Name \t" }))
            .Content.ReadFromJsonAsync<ProfileResponse>();

        Assert.Equal("Padded Name", body!.UserName);
        Assert.Equal("Padded Name", _factory.Auth.UserNameOf(AdminId));
    }

    [Fact]
    public async Task Put_IgnoresUserIdInBody()
    {
        // Trying to rename someone else: the body's userId must be ignored, the JWT user is renamed.
        var response = await _client.PutAsJsonAsync(Url, new { userId = OtherId, userName = "Hijacked" });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<ProfileResponse>();
        Assert.Equal(AdminId, body!.UserId);
        Assert.Equal("Hijacked", _factory.Auth.UserNameOf(AdminId));
        Assert.Equal("No Roles", _factory.Auth.UserNameOf(OtherId));
        Assert.Null(_factory.Auth.UserNameOf("Hijacked"));
    }

    [Fact]
    public async Task Put_IgnoresRolesInBody()
    {
        var response = await _client.PutAsJsonAsync(Url,
            new { userName = "Admin User", roleIds = new[] { "Hacker" }, roles = new[] { "Hacker" } });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var profile = await (await _client.GetAsync(Url)).Content.ReadFromJsonAsync<ProfileResponse>();
        Assert.Equal(["Admin", "User"], profile!.RoleIds);
    }

    [Theory]
    [InlineData("{\"userName\":\"\"}")]
    [InlineData("{\"userName\":\"   \"}")]
    [InlineData("{\"userName\":\" \\t\\n \"}")]
    [InlineData("{\"userName\":null}")]
    [InlineData("{}")]
    public async Task Put_EmptyOrWhitespaceUserName_Returns400AndChangesNothing(string json)
    {
        var response = await PutJson(json);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Contains("UserName", await response.Content.ReadAsStringAsync());
        Assert.Equal("Admin User", _factory.Auth.UserNameOf(AdminId));
    }

    [Fact]
    public async Task Put_UserNameOver200AfterTrim_Returns400()
    {
        var response = await _client.PutAsJsonAsync(Url, new { userName = new string('a', 201) });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("Admin User", _factory.Auth.UserNameOf(AdminId));
    }

    [Fact]
    public async Task Put_200CharsPlusSurroundingSpaces_IsAccepted()
    {
        var name = new string('a', 200);

        var response = await _client.PutAsJsonAsync(Url, new { userName = $"  {name}  " });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(name, _factory.Auth.UserNameOf(AdminId));
    }

    [Fact]
    public async Task Put_UserNoLongerExists_Returns401()
    {
        using var client = ClientFor("deleted@example.com", "Gone");

        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PutAsJsonAsync(Url, new { userName = "X" })).StatusCode);
    }

    // ---- auth ----

    [Fact]
    public async Task NoToken_Returns401AndChangesNothing()
    {
        using var client = _factory.CreateAnonymousClient();

        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync(Url)).StatusCode);
        var put = await client.PutAsJsonAsync(Url, new { userId = AdminId, userName = "Anonymous" });

        Assert.Equal(HttpStatusCode.Unauthorized, put.StatusCode);
        Assert.Equal("Admin User", _factory.Auth.UserNameOf(AdminId));
    }

    [Fact]
    public async Task InvalidToken_Returns401()
    {
        using var client = _factory.CreateAnonymousClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", "not-a-jwt");

        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PutAsJsonAsync(Url, new { userName = "X" })).StatusCode);
    }
}
