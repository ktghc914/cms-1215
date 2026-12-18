using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Reflection;
using CMS.API.Controllers;
using CMS.API.Models;
using CMS.API.Security;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace CMS.API.Tests;

/// <summary>
/// Global JWT authorization: every controller needs a valid Bearer token except AuthController.
/// </summary>
public class AuthorizationApiTests : IDisposable
{
    // Any signed-in user may call this one (appRoles/appUsers are Admin-only, see UserAndRoleAdminOnlyApiTests).
    private const string Protected = "/api/partners";

    private readonly CmsApiFactory _factory = new();

    public void Dispose() => _factory.Dispose();

    private HttpClient ClientWithToken(string? token)
    {
        var client = _factory.CreateAnonymousClient();
        if (token is not null) client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return client;
    }

    /// <summary>"/url" is a GET; "POST /url" posts a minimal valid query.</summary>
    private static Task<HttpResponseMessage> Send(HttpClient client, string endpoint) =>
        endpoint.StartsWith("POST ")
            ? client.PostAsJsonAsync(endpoint["POST ".Length..], new { weekOf = "2026-03-16" })
            : client.GetAsync(endpoint);

    /// <summary>One read endpoint per protected controller (FeaturedPromoItems lists via POST /query).</summary>
    public static TheoryData<string> ProtectedReads =>
    [
        "/api/appRoles",
        "/api/appUsers",
        "/api/publishStatuses",
        "/api/partners",
        "/api/courseGroups",
        "/api/courses",
        "POST /api/featuredPromoItems/query",
        "/api/lookups/appRoles",
        "/api/menu/mine",
        "/api/menuGroups",
        "/api/menuItems",
        "/api/menuAuthorization/User",
    ];

    // ---- 401 without a valid token ----

    [Theory]
    [MemberData(nameof(ProtectedReads))]
    public async Task ProtectedEndpoint_NoToken_Returns401(string url)
    {
        using var client = _factory.CreateAnonymousClient();

        var response = await Send(client, url);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Contains(response.Headers.WwwAuthenticate, h => h.Scheme == "Bearer");
    }

    [Fact]
    public async Task ProtectedWrite_NoToken_Returns401AndChangesNothing()
    {
        using var client = _factory.CreateAnonymousClient();
        var before = (await _factory.AppRoles.GetAllAsync()).Count();

        var post = await client.PostAsJsonAsync("/api/appRoles", new { roleId = "Hacker", roleName = "Hacker" });
        var delete = await client.DeleteAsync("/api/appRoles/User");

        Assert.Equal(HttpStatusCode.Unauthorized, post.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, delete.StatusCode);
        Assert.Equal(before, (await _factory.AppRoles.GetAllAsync()).Count());
    }

    [Theory]
    [InlineData("not-a-jwt")]
    [InlineData("eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.eyJzdWIiOiJhZG1pbkBleGFtcGxlLmNvbSJ9.")]   // alg: none
    public async Task ProtectedEndpoint_MalformedOrUnsignedToken_Returns401(string token)
    {
        using var client = ClientWithToken(token);

        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync(Protected)).StatusCode);
    }

    [Fact]
    public async Task ProtectedEndpoint_TokenSignedWithOtherKey_Returns401()
    {
        var forged = JwtTokenService.CreateToken(CmsApiFactory.TestUser, "some-other-key-0123456789abcdefgh", DateTime.UtcNow);
        using var client = ClientWithToken(forged);

        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync(Protected)).StatusCode);
    }

    [Fact]
    public async Task ProtectedEndpoint_ExpiredToken_Returns401()
    {
        // Issued 25 h ago → expired 1 h ago (beyond the default 5 min clock skew).
        using var client = ClientWithToken(_factory.CreateToken(DateTime.UtcNow.AddHours(-25)));

        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync(Protected)).StatusCode);
    }

    [Fact]
    public async Task ProtectedEndpoint_AfterKeyRotation_OldTokenReturns401()
    {
        var oldToken = _factory.CreateToken();
        _factory.SysConfig.SymmetricSecurityKey = "rotated-signing-key-0123456789abcdef";
        using var client = ClientWithToken(oldToken);

        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync(Protected)).StatusCode);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("too-short")]
    public async Task ProtectedEndpoint_SigningKeyMissingOrTooShort_Returns401(string? key)
    {
        var token = _factory.CreateToken();
        _factory.SysConfig.SymmetricSecurityKey = key;
        using var client = ClientWithToken(token);

        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync(Protected)).StatusCode);
    }

    // ---- 200 with a valid token ----

    [Theory]
    [MemberData(nameof(ProtectedReads))]
    public async Task ProtectedEndpoint_ValidToken_Returns200(string url)
    {
        using var client = ClientWithToken(_factory.CreateToken());

        Assert.Equal(HttpStatusCode.OK, (await Send(client, url)).StatusCode);
    }

    [Fact]
    public async Task ProtectedEndpoint_TokenFromLogin_Returns200()
    {
        using var anonymous = _factory.CreateAnonymousClient();
        var login = await (await anonymous.PostAsJsonAsync("/api/Auth/login",
            new { userId = "admin@example.com", password = FakeAuthRepository.Password }))
            .Content.ReadFromJsonAsync<LoginResponse>();
        using var client = ClientWithToken(login!.AccessToken);

        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync(Protected)).StatusCode);
    }

    [Fact]
    public async Task ProtectedEndpoint_ValidTokenForUserWithoutRoles_Returns200()
    {
        var token = JwtTokenService.CreateToken(
            new AuthUser { UserId = "noroles@example.com", UserName = "No Roles" },
            FakeSysConfigRepository.TestSymmetricSecurityKey, DateTime.UtcNow);
        using var client = ClientWithToken(token);

        // Signed in (any-user endpoints work) but no role means no menu grant, so business endpoints are 403 (audit S-02).
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/menu/mine")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync(Protected)).StatusCode);
    }

    // ---- AuthController stays anonymous ----

    [Fact]
    public async Task Login_WithoutToken_Returns200()
    {
        using var client = _factory.CreateAnonymousClient();

        var response = await client.PostAsJsonAsync("/api/Auth/login",
            new { userId = "admin@example.com", password = FakeAuthRepository.Password });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task Login_WithInvalidStaleToken_StillReturns200()
    {
        // A browser may still send an old / bad token; login must not be blocked by it.
        using var client = ClientWithToken("not-a-jwt");

        var response = await client.PostAsJsonAsync("/api/Auth/login",
            new { userId = "admin@example.com", password = FakeAuthRepository.Password });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task Login_BadCredentialsWithoutToken_ReturnsLogin401NotChallenge()
    {
        using var client = _factory.CreateAnonymousClient();

        var response = await client.PostAsJsonAsync("/api/Auth/login",
            new { userId = "admin@example.com", password = "wrong" });

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Contains("Invalid credentials", await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public void AnonymousActions_AreExactlyLoginAndTokenReportSubmit()
    {
        // ADR 0001: the token report POST (API-key gated) is the one sanctioned exception besides Login.
        var controllers = typeof(Program).Assembly.GetTypes()
            .Where(t => typeof(ControllerBase).IsAssignableFrom(t) && !t.IsAbstract)
            .ToList();
        Assert.DoesNotContain(controllers, t => t.GetCustomAttribute<AllowAnonymousAttribute>() is not null);   // a class-level opt-out would open every action

        var anonymous = controllers
            .SelectMany(t => t.GetMethods()
                .Where(m => m.GetCustomAttribute<AllowAnonymousAttribute>() is not null)
                .Select(m => $"{t.Name}.{m.Name}"))
            .Order(StringComparer.Ordinal)
            .ToList();

        Assert.Equal([$"{nameof(AuthController)}.{nameof(AuthController.Login)}",
                      $"{nameof(TokenReportController)}.{nameof(TokenReportController.Submit)}"], anonymous);
    }

    [Fact]
    public void AuthController_OnlyLoginAllowsAnonymous()
    {
        // The profile actions live on AuthController too, so the class itself must not be [AllowAnonymous].
        Assert.Null(typeof(AuthController).GetCustomAttribute<AllowAnonymousAttribute>());
        var anonymous = typeof(AuthController).GetMethods()
            .Where(m => m.GetCustomAttribute<AllowAnonymousAttribute>() is not null)
            .Select(m => m.Name);

        Assert.Equal([nameof(AuthController.Login)], anonymous);
    }
}
