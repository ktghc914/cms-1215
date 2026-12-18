using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using CMS.API.Models;
using CMS.API.Security;

namespace CMS.API.Tests;

/// <summary>A deactivated user (IsActive = 0) holding a still-valid token is refused with 401 (session check, audit S-05).</summary>
public class InactiveUserSelfServiceApiTests : IDisposable
{
    private const string InactiveId = "inactive@example.com";
    private const string NewPassword = "N3wPassw0rd";

    private static readonly string OldHash = PasswordHasher.Sha256Hex(FakeAuthRepository.Password);

    private readonly CmsApiFactory _factory = new();
    private readonly HttpClient _client;

    public InactiveUserSelfServiceApiTests()
    {
        _client = _factory.CreateAnonymousClient();
        _client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer",
            JwtTokenService.CreateToken(new AuthUser { UserId = InactiveId, UserName = "Inactive User", RoleIds = ["User"] },
                FakeSysConfigRepository.TestSymmetricSecurityKey, DateTime.UtcNow));
    }

    public void Dispose()
    {
        _client.Dispose();
        _factory.Dispose();
    }

    [Fact]
    public async Task ChangePassword_Fails_AndChangesNothing()
    {
        var response = await _client.PostAsJsonAsync("/api/Auth/change-password", new ChangePasswordRequest
        {
            CurrentPassword = FakeAuthRepository.Password,
            NewPassword = NewPassword,
            ConfirmNewPassword = NewPassword,
        });

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.DoesNotContain("accessToken", await response.Content.ReadAsStringAsync(), StringComparison.OrdinalIgnoreCase);
        Assert.Equal(OldHash, _factory.Auth.PasswordHashOf(InactiveId));
        Assert.Null(_factory.Auth.PasswordUpdatedTimeOf(InactiveId));
    }

    [Fact]
    public async Task GetProfile_Returns401()
    {
        var response = await _client.GetAsync("/api/Auth/profile");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task UpdateProfile_Returns401_AndChangesNothing()
    {
        var response = await _client.PutAsJsonAsync("/api/Auth/profile", new ProfileUpdateRequest { UserName = "Renamed" });

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Equal("Inactive User", _factory.Auth.UserNameOf(InactiveId));
    }
}
