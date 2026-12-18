using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using CMS.API.Controllers;
using CMS.API.Models;
using CMS.API.Security;
using Microsoft.AspNetCore.Mvc;

namespace CMS.API.Tests;

/// <summary>POST /api/Auth/change-password: the signed-in user changes only their own password.</summary>
public class ChangePasswordApiTests : IDisposable
{
    private const string Url = "/api/Auth/change-password";
    private const string AdminId = "admin@example.com";     // CmsApiFactory.TestUser
    private const string OtherId = "noroles@example.com";
    private const string NewPassword = "N3wPassw0rd";       // upper + lower + digit, 11 chars

    private static readonly string OldHash = PasswordHasher.Sha256Hex(FakeAuthRepository.Password);

    private readonly CmsApiFactory _factory = new();
    private readonly HttpClient _client;

    // Signed in as CmsApiFactory.TestUser (admin@example.com).
    public ChangePasswordApiTests() => _client = _factory.CreateClient();

    public void Dispose()
    {
        _client.Dispose();
        _factory.Dispose();
    }

    private Task<HttpResponseMessage> Post(string current, string @new, string confirm, HttpClient? client = null) =>
        (client ?? _client).PostAsJsonAsync(Url, new ChangePasswordRequest
        {
            CurrentPassword = current,
            NewPassword = @new,
            ConfirmNewPassword = confirm,
        });

    private void AssertUnchanged(string userId = AdminId)
    {
        Assert.Equal(OldHash, _factory.Auth.PasswordHashOf(userId));
        Assert.Null(_factory.Auth.PasswordUpdatedTimeOf(userId));
    }

    private static async Task AssertBadRequest(HttpResponseMessage response, string field, string message)
    {
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await response.Content.ReadFromJsonAsync<ValidationProblemDetails>();
        Assert.Equal(message, problem!.Title);
        Assert.Equal([message], problem.Errors[field]);
    }

    // ---- success ----

    [Fact]
    public async Task ValidChange_SetsHashOfNewPasswordAndUpdatedTime()
    {
        var before = DateTime.Now;

        var response = await Post(FakeAuthRepository.Password, NewPassword, NewPassword);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(PasswordHasher.Sha256Hex(NewPassword), _factory.Auth.PasswordHashOf(AdminId));
        var updated = _factory.Auth.PasswordUpdatedTimeOf(AdminId);
        Assert.NotNull(updated);
        Assert.InRange(updated!.Value, before, DateTime.Now);   // local time, like the DB's `datetime`
    }

    [Fact]
    public async Task ValidChange_ReturnsFullTokenWithRolesAndNoHash()
    {
        var response = await Post(FakeAuthRepository.Password, NewPassword, NewPassword);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var json = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain("ash", json);
        var body = (await response.Content.ReadFromJsonAsync<ChangePasswordResponse>())!;
        Assert.Equal(AdminId, body.UserId);
        Assert.Equal("Admin User", body.UserName);
        var jwt = new Microsoft.IdentityModel.JsonWebTokens.JsonWebToken(body.AccessToken);
        Assert.Equal(["Admin", "User"], jwt.Claims.Where(c => c.Type == JwtTokenService.RoleClaim).Select(c => c.Value).Order());
        Assert.DoesNotContain(jwt.Claims, c => c.Type == JwtTokenService.RestrictedTokenClaim);
    }

    [Fact]
    public async Task RestrictedToken_ChangesPassword_AndReturnedTokenWorksElsewhere()
    {
        using var anonymous = _factory.CreateAnonymousClient();
        var login = await (await anonymous.PostAsJsonAsync("/api/Auth/login",
            new { userId = FakeAuthRepository.DefaultUserId, password = FakeSysConfigRepository.TestDefaultPassword }))
            .Content.ReadFromJsonAsync<LoginResponse>();
        Assert.True(login!.MustChangePassword);
        anonymous.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", login.AccessToken);

        var response = await Post(FakeSysConfigRepository.TestDefaultPassword, NewPassword, NewPassword, anonymous);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = (await response.Content.ReadFromJsonAsync<ChangePasswordResponse>())!;
        Assert.False(string.IsNullOrEmpty(body.AccessToken));
        Assert.Equal(HttpStatusCode.Forbidden, (await anonymous.GetAsync("/api/Auth/profile")).StatusCode);   // old restricted token
        anonymous.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", body.AccessToken);
        var profile = await anonymous.GetAsync("/api/Auth/profile");
        Assert.Equal(HttpStatusCode.OK, profile.StatusCode);
    }

    [Fact]
    public async Task NewPasswordEqualToDefault_Rejected()
    {
        var response = await Post(FakeAuthRepository.Password, FakeSysConfigRepository.TestDefaultPassword, FakeSysConfigRepository.TestDefaultPassword);

        await AssertBadRequest(response, nameof(ChangePasswordRequest.NewPassword), AuthController.NewPasswordIsDefaultMessage);
        AssertUnchanged();
    }

    [Fact]
    public void NewPasswordIsDefaultMessage_IsBilingual()
    {
        Assert.Matches(@"\p{IsCJKUnifiedIdeographs}", AuthController.NewPasswordIsDefaultMessage);
        Assert.Matches("[A-Za-z]{4}", AuthController.NewPasswordIsDefaultMessage);
    }

    [Fact]
    public async Task ValidChange_NewPasswordWorksForLogin_OldDoesNot()
    {
        await Post(FakeAuthRepository.Password, NewPassword, NewPassword);
        using var anonymous = _factory.CreateAnonymousClient();

        var oldLogin = await anonymous.PostAsJsonAsync("/api/Auth/login", new { userId = AdminId, password = FakeAuthRepository.Password });
        var newLogin = await anonymous.PostAsJsonAsync("/api/Auth/login", new { userId = AdminId, password = NewPassword });

        Assert.Equal(HttpStatusCode.Unauthorized, oldLogin.StatusCode);
        Assert.Equal(HttpStatusCode.OK, newLogin.StatusCode);
    }

    [Fact]
    public async Task ChangesOnlyTheJwtUser()
    {
        var client = _factory.CreateAnonymousClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer",
            JwtTokenService.CreateToken(new AuthUser { UserId = OtherId, UserName = "No Roles" },
                FakeSysConfigRepository.TestSymmetricSecurityKey, DateTime.UtcNow));

        var response = await Post(FakeAuthRepository.Password, NewPassword, NewPassword, client);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(PasswordHasher.Sha256Hex(NewPassword), _factory.Auth.PasswordHashOf(OtherId));
        AssertUnchanged(AdminId);
    }

    [Fact]
    public async Task UserIdInBody_IsIgnored()
    {
        var response = await _client.PostAsJsonAsync(Url, new
        {
            userId = OtherId,
            currentPassword = FakeAuthRepository.Password,
            newPassword = NewPassword,
            confirmNewPassword = NewPassword,
        });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(PasswordHasher.Sha256Hex(NewPassword), _factory.Auth.PasswordHashOf(AdminId));
        AssertUnchanged(OtherId);
    }

    // ---- wrong current password ----

    [Fact]
    public async Task WrongCurrentPassword_Returns400AndChangesNothing()
    {
        var response = await Post("Wr0ngPassword!", NewPassword, NewPassword);

        await AssertBadRequest(response, nameof(ChangePasswordRequest.CurrentPassword), AuthController.CurrentPasswordWrongMessage);
        AssertUnchanged();
    }


    [Fact]
    public async Task WrongCurrentPassword_WithNewEqualToDefault_OnlyReportsTheCurrentPassword()
    {
        // The current password is checked first, so a caller who doesn't know it learns nothing about the default.
        var response = await Post("Wr0ngPassword!", FakeSysConfigRepository.TestDefaultPassword, FakeSysConfigRepository.TestDefaultPassword);

        await AssertBadRequest(response, nameof(ChangePasswordRequest.CurrentPassword), AuthController.CurrentPasswordWrongMessage);
        AssertUnchanged();
    }

    [Fact]
    public async Task WrongCurrentPassword_WithMismatchedConfirm_OnlyReportsTheCurrentPassword()
    {
        var response = await Post("Wr0ngPassword!", NewPassword, NewPassword + "x");

        await AssertBadRequest(response, nameof(ChangePasswordRequest.CurrentPassword), AuthController.CurrentPasswordWrongMessage);
        AssertUnchanged();
    }
    [Fact]
    public async Task WrongCurrentPassword_IsNot401_SoTheUiStaysSignedIn()
    {
        var response = await Post("Wr0ngPassword!", NewPassword, NewPassword);

        Assert.NotEqual(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    // ---- complexity ----

    [Theory]
    [InlineData("Ab1!xyz")]      // 7 chars, even with all four classes
    [InlineData("Ab1")]
    public async Task NewPasswordShorterThan8_Rejected(string weak)
    {
        var response = await Post(FakeAuthRepository.Password, weak, weak);

        await AssertBadRequest(response, nameof(ChangePasswordRequest.NewPassword), PasswordPolicy.ComplexityMessage);
        AssertUnchanged();
    }

    [Theory]
    [InlineData("abcdefghij")]   // lowercase only
    [InlineData("ABCDEFGHIJ")]   // uppercase only
    [InlineData("1234567890")]   // digits only
    [InlineData("abcdefgh12")]   // lowercase + digit
    [InlineData("ABCDEFGH!!")]   // uppercase + symbol
    [InlineData("abcdEFGHij")]   // lowercase + uppercase
    public async Task NewPasswordWithFewerThan3Classes_Rejected(string weak)
    {
        var response = await Post(FakeAuthRepository.Password, weak, weak);

        await AssertBadRequest(response, nameof(ChangePasswordRequest.NewPassword), PasswordPolicy.ComplexityMessage);
        AssertUnchanged();
    }

    [Theory]
    [InlineData("Abcdefg1")]     // upper + lower + digit
    [InlineData("abcdefg1!")]    // lower + digit + symbol
    [InlineData("ABCDEFG1!")]    // upper + digit + symbol
    [InlineData("Abcdefgh!")]    // upper + lower + symbol
    public async Task NewPasswordWith3Of4ClassesAnd8Chars_Accepted(string strong)
    {
        var response = await Post(FakeAuthRepository.Password, strong, strong);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(PasswordHasher.Sha256Hex(strong), _factory.Auth.PasswordHashOf(AdminId));
    }

    [Fact]
    public async Task ComplexityMessage_IsBilingual()
    {
        var response = await Post(FakeAuthRepository.Password, "short", "short");
        var problem = await response.Content.ReadFromJsonAsync<ValidationProblemDetails>();

        Assert.StartsWith("密碼長度至少需 8 碼，且內容須至少包含四種字元的其中三種：大寫英文／小寫英文／數字／符號", problem!.Title);
        Assert.Contains("Password must be at least 8 characters", problem.Title);
    }

    // ---- confirmation ----

    [Fact]
    public async Task NewAndConfirmMismatch_Returns400AndChangesNothing()
    {
        var response = await Post(FakeAuthRepository.Password, NewPassword, NewPassword + "x");

        await AssertBadRequest(response, nameof(ChangePasswordRequest.ConfirmNewPassword), AuthController.ConfirmMismatchMessage);
        AssertUnchanged();
    }

    [Fact]
    public async Task ConfirmDiffersOnlyByCase_IsAMismatch()
    {
        var response = await Post(FakeAuthRepository.Password, NewPassword, NewPassword.ToLowerInvariant());

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        AssertUnchanged();
    }

    // ---- request validation / auth ----

    [Theory]
    [InlineData("""{ "newPassword": "N3wPassw0rd", "confirmNewPassword": "N3wPassw0rd" }""")]
    [InlineData("""{ "currentPassword": "", "newPassword": "N3wPassw0rd", "confirmNewPassword": "N3wPassw0rd" }""")]
    [InlineData("""{ "currentPassword": "P@ssw0rd!", "confirmNewPassword": "N3wPassw0rd" }""")]
    [InlineData("""{ "currentPassword": "P@ssw0rd!", "newPassword": "N3wPassw0rd" }""")]
    public async Task MissingField_Returns400(string json)
    {
        var response = await _client.PostAsync(Url, new StringContent(json, System.Text.Encoding.UTF8, "application/json"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        AssertUnchanged();
    }

    [Fact]
    public async Task NoToken_Returns401AndChangesNothing()
    {
        using var anonymous = _factory.CreateAnonymousClient();

        var response = await Post(FakeAuthRepository.Password, NewPassword, NewPassword, anonymous);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        AssertUnchanged();
    }

    [Fact]
    public async Task UserNoLongerExists_Returns401()
    {
        var client = _factory.CreateAnonymousClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer",
            JwtTokenService.CreateToken(new AuthUser { UserId = "deleted@example.com", UserName = "Gone" },
                FakeSysConfigRepository.TestSymmetricSecurityKey, DateTime.UtcNow));

        var response = await Post(FakeAuthRepository.Password, NewPassword, NewPassword, client);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task DefaultPasswordMissing_Returns500AndChangesNothing()
    {
        _factory.SysConfig.DefaultPassword = null;

        var response = await Post(FakeAuthRepository.Password, NewPassword, NewPassword);

        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        AssertUnchanged();
    }

    [Fact]
    public async Task SigningKeyUnusable_DoesNotChangeThePassword()
    {
        _factory.SysConfig.SymmetricSecurityKey = null;

        var response = await Post(FakeAuthRepository.Password, NewPassword, NewPassword);

        // Rejected before the UPDATE (401 from the JWT check, or 500 from the controller); never a change followed by an error.
        Assert.NotEqual(HttpStatusCode.OK, response.StatusCode);
        AssertUnchanged();
    }
}
