using System.Net;
using System.Net.Http.Headers;
using CMS.API.Models;
using CMS.API.Security;

namespace CMS.API.Tests;

/// <summary>A still-valid token stops working when the account behind it changes (audit S-05).</summary>
public class SessionStateCheckApiTests : IDisposable
{
    private const string UserId = "session@example.com";
    private const string Url = "/api/menu/mine";

    private readonly CmsApiFactory _factory = new();

    public void Dispose() => _factory.Dispose();

    private static AuthUser Member(params string[] roles) => new() { UserId = UserId, UserName = "Session User", RoleIds = [.. roles] };

    private async Task<HttpStatusCode> Call(string token)
    {
        using var client = _factory.CreateAnonymousClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return (await client.GetAsync(Url)).StatusCode;
    }

    private Task ChangePasswordNow() => _factory.Auth.ChangePasswordAsync(
        UserId, PasswordHasher.Sha256Hex(FakeAuthRepository.Password), PasswordHasher.Sha256Hex("Another-P@ss1"), DateTime.Now);

    [Fact]
    public async Task Token_ForAnActiveUser_WorksUntilSomethingChanges()
    {
        var token = _factory.TokenFor(Member("User"));

        Assert.Equal(HttpStatusCode.OK, await Call(token));
    }

    [Fact]
    public async Task Token_IssuedBeforeAPasswordChange_IsRefused()
    {
        var token = JwtTokenService.CreateToken(Member("User"), FakeSysConfigRepository.TestSymmetricSecurityKey, DateTime.UtcNow.AddMinutes(-30));
        _factory.Auth.EnsureUser(Member("User"));
        Assert.Equal(HttpStatusCode.OK, await Call(token));

        await ChangePasswordNow();

        Assert.Equal(HttpStatusCode.Unauthorized, await Call(token));
    }

    [Fact]
    public async Task Token_IssuedAfterAPasswordChange_Works()
    {
        _factory.Auth.EnsureUser(Member("User"));
        await ChangePasswordNow();

        Assert.Equal(HttpStatusCode.OK, await Call(JwtTokenService.CreateToken(Member("User"), FakeSysConfigRepository.TestSymmetricSecurityKey, DateTime.UtcNow)));
    }

    [Fact]
    public async Task Token_AfterTheUsersRolesChange_IsRefused()
    {
        var token = _factory.TokenFor(Member("User"));
        Assert.Equal(HttpStatusCode.OK, await Call(token));

        _factory.Auth.EnsureUser(Member("User", "Admin"));

        Assert.Equal(HttpStatusCode.Unauthorized, await Call(token));
    }

    [Fact]
    public async Task Token_ForAMissingUser_IsRefused() =>
        Assert.Equal(HttpStatusCode.Unauthorized,
            await Call(JwtTokenService.CreateToken(Member("User"), FakeSysConfigRepository.TestSymmetricSecurityKey, DateTime.UtcNow)));
}
