using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.RegularExpressions;
using CMS.API.Controllers;
using CMS.API.Models;
using CMS.API.Security;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.IdentityModel.JsonWebTokens;

namespace CMS.API.Tests;

/// <summary>A user on the system default password gets a restricted token that only change-password accepts.</summary>
public class ForcedPasswordChangeApiTests : IDisposable
{
    private const string Login = "/api/Auth/login";

    private readonly CmsApiFactory _factory = new();

    public void Dispose() => _factory.Dispose();

    private async Task<LoginResponse> LoginAs(string userId, string password)
    {
        using var client = _factory.CreateAnonymousClient();
        var response = await client.PostAsJsonAsync(Login, new { userId, password });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<LoginResponse>())!;
    }

    private HttpClient ClientWith(string token)
    {
        var client = _factory.CreateAnonymousClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return client;
    }

    [Fact]
    public async Task DefaultPasswordLogin_ReturnsRestrictedTokenAndFlag()
    {
        var before = DateTime.UtcNow;
        using var anonymous = _factory.CreateAnonymousClient();

        var response = await anonymous.PostAsJsonAsync(Login,
            new { userId = FakeAuthRepository.DefaultUserId, password = FakeSysConfigRepository.TestDefaultPassword });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var json = await response.Content.ReadAsStringAsync();
        Assert.Contains("\"mustChangePassword\":true", json);
        var body = (await response.Content.ReadFromJsonAsync<LoginResponse>())!;
        Assert.True(body.MustChangePassword);
        var jwt = new JsonWebToken(body.AccessToken);
        Assert.Contains(jwt.Claims, c => c.Type == JwtTokenService.RestrictedTokenClaim);
        Assert.DoesNotContain(jwt.Claims, c => c.Type == JwtTokenService.RoleClaim);
        Assert.Equal(TimeSpan.FromMinutes(15), jwt.ValidTo - jwt.IssuedAt);
        Assert.InRange(jwt.ValidTo, before.AddMinutes(15).AddSeconds(-1), DateTime.UtcNow.AddMinutes(15).AddSeconds(1));
    }

    [Fact]
    public async Task NormalLogin_ReturnsFullTokenAndFlagFalse()
    {
        var body = await LoginAs("admin@example.com", FakeAuthRepository.Password);

        Assert.False(body.MustChangePassword);
        var jwt = new JsonWebToken(body.AccessToken);
        Assert.DoesNotContain(jwt.Claims, c => c.Type == JwtTokenService.RestrictedTokenClaim);
        Assert.Contains(jwt.Claims, c => c.Type == JwtTokenService.RoleClaim);
        Assert.Equal(TimeSpan.FromHours(24), jwt.ValidTo - jwt.IssuedAt);
    }

    [Fact]
    public async Task RestrictedToken_ForAdminUser_IsForbiddenOnAdminEndpoint()
    {
        var body = await LoginAs(FakeAuthRepository.DefaultUserId, FakeSysConfigRepository.TestDefaultPassword);
        using var client = ClientWith(body.AccessToken);

        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync("/api/appRoles")).StatusCode);
    }

    [Fact]
    public async Task ResetPassword_ThenLogin_IsRestricted()
    {
        using var admin = _factory.CreateClient();
        var reset = await admin.PostAsJsonAsync("/api/Auth/reset-password", new ResetPasswordRequest { UserId = "noroles@example.com" });
        Assert.Equal(HttpStatusCode.OK, reset.StatusCode);
        var initial = (await reset.Content.ReadFromJsonAsync<ResetPasswordResult>())!.InitialPassword;

        var body = await LoginAs("noroles@example.com", initial);

        Assert.True(body.MustChangePassword);
        using var client = ClientWith(body.AccessToken);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync("/api/appRoles")).StatusCode);
    }

    [Fact]
    public async Task Login_DefaultPasswordMissing_Returns500()
    {
        _factory.SysConfig.DefaultPassword = null;
        using var anonymous = _factory.CreateAnonymousClient();

        var response = await anonymous.PostAsJsonAsync(Login,
            new { userId = "admin@example.com", password = FakeAuthRepository.Password });

        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        Assert.DoesNotContain("accessToken", await response.Content.ReadAsStringAsync(), StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task OneTimePassword_MustBeChanged_AndTheFlagClearsAfterTheChange()
    {
        using var admin = _factory.CreateClient();
        var reset = await admin.PostAsJsonAsync("/api/Auth/reset-password", new ResetPasswordRequest { UserId = "noroles@example.com" });
        var initial = (await reset.Content.ReadFromJsonAsync<ResetPasswordResult>())!.InitialPassword;
        var restricted = await LoginAs("noroles@example.com", initial);
        Assert.True(restricted.MustChangePassword);

        using var client = ClientWith(restricted.AccessToken);
        var change = await client.PostAsJsonAsync("/api/Auth/change-password", new
        {
            currentPassword = initial, newPassword = "Brand-New#Pass9", confirmNewPassword = "Brand-New#Pass9",
        });
        Assert.Equal(HttpStatusCode.OK, change.StatusCode);

        var again = await LoginAs("noroles@example.com", "Brand-New#Pass9");
        Assert.False(again.MustChangePassword);
    }

    [Fact]
    public async Task RestrictedToken_IsForbiddenOnEveryActionExceptChangePassword()
    {
        var token = (await LoginAs(FakeAuthRepository.DefaultUserId, FakeSysConfigRepository.TestDefaultPassword)).AccessToken;
        using var client = ClientWith(token);

        var endpoints = _factory.Services.GetRequiredService<EndpointDataSource>().Endpoints
            .OfType<RouteEndpoint>()
            .Select(e => (Endpoint: e, Action: e.Metadata.GetMetadata<ControllerActionDescriptor>()))
            .Where(x => x.Action is not null)
            .ToList();
        Assert.True(endpoints.Count > 20, "controller actions should be discovered");

        var checkedCount = 0;
        foreach (var (endpoint, action) in endpoints)
        {
            var isAnonymous = endpoint.Metadata.GetMetadata<Microsoft.AspNetCore.Authorization.IAllowAnonymous>() is not null;
            if (isAnonymous) continue;   // Login and the API-key endpoint are exempt by design

            var method = endpoint.Metadata.GetMetadata<HttpMethodMetadata>()!.HttpMethods.First();
            var path = "/" + Regex.Replace(endpoint.RoutePattern.RawText!, @"\{[^}]+\}", "1");
            using var request = new HttpRequestMessage(new HttpMethod(method), path);
            if (method is "POST" or "PUT" or "PATCH")
                request.Content = JsonContent.Create(new { });

            var response = await client.SendAsync(request);

            var isChangePassword = action!.ControllerTypeInfo.AsType() == typeof(AuthController) && action.MethodInfo.Name == nameof(AuthController.ChangePassword);
            if (isChangePassword)
                Assert.NotEqual(HttpStatusCode.Forbidden, response.StatusCode);
            else
                Assert.True(response.StatusCode == HttpStatusCode.Forbidden,
                    $"{method} {path} returned {(int)response.StatusCode}, expected 403");
            checkedCount++;
        }
        Assert.True(checkedCount > 20);
    }

    [Fact]
    public async Task ChangingTheConfiguredDefault_FlipsWhichUserIsRestrictedAtNextLogin()
    {
        // default@example.com is stored with the old default; admin@example.com with FakeAuthRepository.Password.
        Assert.True((await LoginAs(FakeAuthRepository.DefaultUserId, FakeSysConfigRepository.TestDefaultPassword)).MustChangePassword);
        Assert.False((await LoginAs("admin@example.com", FakeAuthRepository.Password)).MustChangePassword);

        _factory.SysConfig.DefaultPassword = FakeAuthRepository.Password;

        Assert.False((await LoginAs(FakeAuthRepository.DefaultUserId, FakeSysConfigRepository.TestDefaultPassword)).MustChangePassword);
        Assert.True((await LoginAs("admin@example.com", FakeAuthRepository.Password)).MustChangePassword);
    }
}
