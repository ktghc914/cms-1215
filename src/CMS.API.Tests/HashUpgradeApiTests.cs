using System.Net;
using System.Net.Http.Json;
using CMS.API.Models;
using CMS.API.Security;

namespace CMS.API.Tests;

/// <summary>Sign-in replaces an old-format password hash with a current one, without ending other sessions.</summary>
public class HashUpgradeApiTests
{
    private const string UserId = "admin@example.com";
    private readonly CmsApiFactory _factory = new();

    private Task<HttpResponseMessage> SignInAsync(string password) =>
        _factory.CreateAnonymousClient().PostAsJsonAsync("/api/auth/login", new { userId = UserId, password });

    [Fact]
    public async Task SuccessfulSignIn_ReplacesALegacyHash_KeepingThePasswordAndPasswordUpdatedTime()
    {
        Assert.Matches("^[0-9a-f]{64}$", _factory.Auth.PasswordHashOf(UserId));
        var before = _factory.Auth.PasswordUpdatedTimeOf(UserId);

        var response = await SignInAsync(FakeAuthRepository.Password);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var stored = _factory.Auth.PasswordHashOf(UserId)!;
        Assert.StartsWith("pbkdf2-sha256$", stored);
        Assert.True(PasswordHasher.Verify(FakeAuthRepository.Password, stored));
        Assert.Equal(before, _factory.Auth.PasswordUpdatedTimeOf(UserId));

        // The new hash works for the next sign-in and is not rewritten again.
        Assert.Equal(HttpStatusCode.OK, (await SignInAsync(FakeAuthRepository.Password)).StatusCode);
        Assert.Equal(stored, _factory.Auth.PasswordHashOf(UserId));
    }

    [Fact]
    public async Task WrongPassword_LeavesTheHashAlone()
    {
        var factory = new CmsApiFactory();
        var legacy = factory.Auth.PasswordHashOf(UserId);

        var response = await factory.CreateAnonymousClient()
            .PostAsJsonAsync("/api/auth/login", new { userId = UserId, password = "Wr0ng-Secret!" });

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Equal(legacy, factory.Auth.PasswordHashOf(UserId));
    }

    [Fact]
    public async Task SessionsIssuedBeforeTheUpgrade_StayValid()
    {
        var factory = new CmsApiFactory();
        var token = factory.TokenFor(new AuthUser { UserId = UserId, UserName = "Admin User", RoleIds = ["Admin", "User"] });
        var client = factory.CreateAnonymousClient();
        client.DefaultRequestHeaders.Authorization = new("Bearer", token);

        await factory.CreateAnonymousClient().PostAsJsonAsync("/api/auth/login", new { userId = UserId, password = FakeAuthRepository.Password });

        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/auth/profile")).StatusCode);
    }
}
