using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Reflection;
using CMS.API.Controllers;
using CMS.API.Models;
using CMS.API.Security;
using Microsoft.AspNetCore.Authorization;

namespace CMS.API.Tests;

/// <summary>POST /api/Auth/reset-password: an Admin resets another user's password to the SysConfig default.</summary>
public class ResetPasswordApiTests : IDisposable
{
    private const string Url = "/api/Auth/reset-password";
    private const string AdminId = "admin@example.com";     // CmsApiFactory.TestUser (role Admin)
    private const string TargetId = "noroles@example.com";

    private static readonly string OldHash = PasswordHasher.Sha256Hex(FakeAuthRepository.Password);

    private readonly CmsApiFactory _factory = new();
    private readonly HttpClient _client;

    // Signed in as CmsApiFactory.TestUser, who has the Admin role.
    public ResetPasswordApiTests() => _client = _factory.CreateClient();

    public void Dispose()
    {
        _client.Dispose();
        _factory.Dispose();
    }

    private Task<HttpResponseMessage> Post(string userId, HttpClient? client = null) =>
        (client ?? _client).PostAsJsonAsync(Url, new ResetPasswordRequest { UserId = userId });

    /// <summary>A client signed in as <paramref name="userId"/> with exactly <paramref name="roles"/>.</summary>
    private HttpClient ClientWithRoles(string userId, params string[] roles)
    {
        var client = _factory.CreateAnonymousClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer",
            JwtTokenService.CreateToken(new AuthUser { UserId = userId, UserName = userId, RoleIds = [.. roles] },
                FakeSysConfigRepository.TestSymmetricSecurityKey, DateTime.UtcNow));
        return client;
    }

    private void AssertUnchanged(string userId = TargetId)
    {
        Assert.Equal(OldHash, _factory.Auth.PasswordHashOf(userId));
        Assert.Null(_factory.Auth.PasswordUpdatedTimeOf(userId));
    }

    // ---- Admin: success ----

    [Fact]
    public async Task Admin_SetsHashOfSysConfigDefaultAndUpdatedTime()
    {
        var before = DateTime.Now;

        var response = await Post(TargetId);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal(PasswordHasher.Sha256Hex(FakeSysConfigRepository.TestDefaultPassword), _factory.Auth.PasswordHashOf(TargetId));
        var updated = _factory.Auth.PasswordUpdatedTimeOf(TargetId);
        Assert.NotNull(updated);
        Assert.InRange(updated!.Value, before, DateTime.Now);   // local time, like the DB's `datetime`
    }

    [Fact]
    public async Task Admin_ReadsTheDefaultPasswordAtRuntime()
    {
        _factory.SysConfig.DefaultPassword = "Changed#Default9";

        var response = await Post(TargetId);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal(PasswordHasher.Sha256Hex("Changed#Default9"), _factory.Auth.PasswordHashOf(TargetId));
    }

    [Fact]
    public async Task Admin_ReturnsNoBody_NoPasswordOrHash()
    {
        var response = await Post(TargetId);
        var body = await response.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal("", body);
        Assert.DoesNotContain(FakeSysConfigRepository.TestDefaultPassword, body);
        Assert.DoesNotContain(PasswordHasher.Sha256Hex(FakeSysConfigRepository.TestDefaultPassword), body, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task Admin_TargetCanLogInWithTheDefaultPassword_NotTheOldOne()
    {
        await Post(TargetId);
        using var anonymous = _factory.CreateAnonymousClient();

        var oldLogin = await anonymous.PostAsJsonAsync("/api/Auth/login", new { userId = TargetId, password = FakeAuthRepository.Password });
        var newLogin = await anonymous.PostAsJsonAsync("/api/Auth/login", new { userId = TargetId, password = FakeSysConfigRepository.TestDefaultPassword });

        Assert.Equal(HttpStatusCode.Unauthorized, oldLogin.StatusCode);
        Assert.Equal(HttpStatusCode.OK, newLogin.StatusCode);
    }

    [Fact]
    public async Task Admin_ChangesOnlyTheTargetUser()
    {
        await Post(TargetId);

        AssertUnchanged(AdminId);
    }

    // ---- Admin: failures ----

    [Fact]
    public async Task UnknownUser_Returns404()
    {
        var response = await Post("nobody@example.com");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task UserIdMatchIsExact()
    {
        var response = await Post(TargetId.ToUpperInvariant());

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        AssertUnchanged();
    }

    [Theory]
    [InlineData("""{ }""")]
    [InlineData("""{ "userId": "" }""")]
    public async Task MissingUserId_Returns400(string json)
    {
        var response = await _client.PostAsync(Url, new StringContent(json, System.Text.Encoding.UTF8, "application/json"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        AssertUnchanged();
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    public async Task DefaultPasswordNotConfigured_Returns500AndChangesNothing(string? defaultPassword)
    {
        _factory.SysConfig.DefaultPassword = defaultPassword;

        var response = await Post(TargetId);

        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        AssertUnchanged();
    }

    // ---- access control ----

    [Fact]
    public async Task NonAdmin_Returns403AndChangesNothing()
    {
        using var client = ClientWithRoles("user@example.com", "User");

        var response = await Post(TargetId, client);

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        AssertUnchanged();
    }

    [Fact]
    public async Task NoRoles_Returns403AndChangesNothing()
    {
        using var client = ClientWithRoles(TargetId);

        var response = await Post(TargetId, client);   // not even for their own account

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        AssertUnchanged();
    }

    [Fact]
    public async Task RoleCheckIsCaseSensitive()
    {
        using var client = ClientWithRoles("user@example.com", "admin");

        var response = await Post(TargetId, client);

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        AssertUnchanged();
    }

    [Fact]
    public async Task NoToken_Returns401AndChangesNothing()
    {
        using var anonymous = _factory.CreateAnonymousClient();

        var response = await Post(TargetId, anonymous);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        AssertUnchanged();
    }

    [Fact]
    public void Endpoint_IsRestrictedToTheAdminRole()
    {
        var attribute = typeof(AuthController).GetMethod(nameof(AuthController.ResetPassword))!
            .GetCustomAttribute<AuthorizeAttribute>();

        Assert.NotNull(attribute);
        Assert.Equal("Admin", attribute!.Roles);
    }
}
