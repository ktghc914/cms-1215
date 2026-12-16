using System.Net;
using System.Net.Http.Json;
using System.Text;
using CMS.API.Models;
using CMS.API.Security;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

namespace CMS.API.Tests;

/// <summary>Endpoint tests for POST /api/Auth/login.</summary>
public class AuthApiTests : IDisposable
{
    private const string Url = "/api/Auth/login";
    private const string AdminId = "admin@example.com";

    private readonly CmsApiFactory _factory = new();
    private readonly HttpClient _client;

    // No Authorization header: login must work for anonymous callers.
    public AuthApiTests() => _client = _factory.CreateAnonymousClient();

    public void Dispose()
    {
        _client.Dispose();
        _factory.Dispose();
    }

    private Task<HttpResponseMessage> Login(string userId, string password) =>
        _client.PostAsJsonAsync(Url, new { userId, password });

    private static async Task<TokenValidationResult> Validate(string token, string key = FakeSysConfigRepository.TestSymmetricSecurityKey) =>
        await new JsonWebTokenHandler().ValidateTokenAsync(token, new TokenValidationParameters
        {
            ValidateIssuer = false,
            ValidateAudience = false,
            ValidateLifetime = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(key)),
        });

    // ---- success ----

    [Fact]
    public async Task Login_ValidActiveUser_ReturnsProfileWithSignedToken()
    {
        var response = await Login(AdminId, FakeAuthRepository.Password);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<LoginResponse>();
        Assert.Equal(AdminId, body!.UserId);
        Assert.Equal("Admin User", body.UserName);
        Assert.False(string.IsNullOrEmpty(body.AccessToken));

        var result = await Validate(body.AccessToken);
        Assert.True(result.IsValid, result.Exception?.Message);
        Assert.Equal(SecurityAlgorithms.HmacSha256, ((JsonWebToken)result.SecurityToken).Alg);
    }

    [Fact]
    public async Task Login_TokenSignedWithConfiguredKey_RejectedByOtherKey()
    {
        var body = await (await Login(AdminId, FakeAuthRepository.Password)).Content.ReadFromJsonAsync<LoginResponse>();

        var result = await Validate(body!.AccessToken, "some-other-key-0123456789abcdefgh");

        Assert.False(result.IsValid);
    }

    [Fact]
    public async Task Login_SigningKeyIsReadAtRuntime()
    {
        const string rotated = "rotated-signing-key-0123456789abcdef";
        _factory.SysConfig.SymmetricSecurityKey = rotated;

        var body = await (await Login(AdminId, FakeAuthRepository.Password)).Content.ReadFromJsonAsync<LoginResponse>();

        Assert.True((await Validate(body!.AccessToken, rotated)).IsValid);
        Assert.False((await Validate(body.AccessToken)).IsValid);
    }

    [Fact]
    public async Task Login_TokenCarriesUserIdUserNameAndRoleClaims()
    {
        var body = await (await Login(AdminId, FakeAuthRepository.Password)).Content.ReadFromJsonAsync<LoginResponse>();
        var jwt = new JsonWebToken(body!.AccessToken);

        Assert.Equal(AdminId, jwt.GetClaim(JwtTokenService.UserIdClaim).Value);
        Assert.Equal("Admin User", jwt.GetClaim(JwtTokenService.UserNameClaim).Value);
        Assert.Equal(["Admin", "User"],
            jwt.Claims.Where(c => c.Type == JwtTokenService.RoleClaim).Select(c => c.Value).Order());
    }

    [Fact]
    public async Task Login_UserWithoutRoles_TokenHasNoRoleClaims()
    {
        var response = await Login("noroles@example.com", FakeAuthRepository.Password);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<LoginResponse>();
        Assert.DoesNotContain(new JsonWebToken(body!.AccessToken).Claims, c => c.Type == JwtTokenService.RoleClaim);
    }

    [Fact]
    public async Task Login_TokenExpiresAbout24HoursAfterIssue()
    {
        var before = DateTime.UtcNow;
        var body = await (await Login(AdminId, FakeAuthRepository.Password)).Content.ReadFromJsonAsync<LoginResponse>();
        var after = DateTime.UtcNow;
        var jwt = new JsonWebToken(body!.AccessToken);

        Assert.Equal(TimeSpan.FromHours(24), jwt.ValidTo - jwt.IssuedAt);
        // exp/iat are whole seconds, so allow one second of truncation either side.
        Assert.InRange(jwt.ValidTo, before.AddHours(24).AddSeconds(-1), after.AddHours(24).AddSeconds(1));
    }

    [Fact]
    public async Task Login_ResponseNeverContainsPasswordHash()
    {
        var json = await (await Login(AdminId, FakeAuthRepository.Password)).Content.ReadAsStringAsync();

        Assert.DoesNotContain("passwordHash", json, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain(PasswordHasher.Sha256Hex(FakeAuthRepository.Password), json, StringComparison.OrdinalIgnoreCase);
        // The token payload must not carry it either (it's only base64url, not encrypted).
        var token = (await (await Login(AdminId, FakeAuthRepository.Password)).Content.ReadFromJsonAsync<LoginResponse>())!.AccessToken;
        var payload = Encoding.UTF8.GetString(Base64UrlEncoder.DecodeBytes(token.Split('.')[1]));
        Assert.DoesNotContain(PasswordHasher.Sha256Hex(FakeAuthRepository.Password), payload, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain(FakeSysConfigRepository.TestSymmetricSecurityKey, json);
    }

    // ---- failures: all the same generic 401 ----

    public static TheoryData<string, string> BadCredentials => new()
    {
        { AdminId, "wrong-password" },                         // wrong password
        { "nobody@example.com", FakeAuthRepository.Password }, // unknown UserId
        { "inactive@example.com", FakeAuthRepository.Password }, // IsActive = 0
        { "ADMIN@example.com", FakeAuthRepository.Password },  // UserId must match exactly
    };

    [Theory]
    [MemberData(nameof(BadCredentials))]
    public async Task Login_BadCredentials_Returns401WithGenericMessage(string userId, string password)
    {
        var response = await Login(userId, password);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        var json = await response.Content.ReadAsStringAsync();
        Assert.Contains("Invalid credentials", json);
        Assert.DoesNotContain("accessToken", json, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("passwordHash", json, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task Login_AllFailureReasons_ProduceIdenticalBodies()
    {
        var bodies = new List<string>();
        foreach (var row in BadCredentials)
        {
            var json = await (await Login((string)row[0], (string)row[1])).Content.ReadAsStringAsync();
            // traceId differs per request; compare everything else.
            bodies.Add(System.Text.RegularExpressions.Regex.Replace(json, "\"traceId\":\"[^\"]*\"", ""));
        }

        Assert.Single(bodies.Distinct());
    }

    // ---- validation / config ----

    [Theory]
    [InlineData("{\"password\":\"x\"}")]
    [InlineData("{\"userId\":\"admin@example.com\"}")]
    public async Task Login_MissingField_Returns400(string body)
    {
        var response = await _client.PostAsync(Url, new StringContent(body, Encoding.UTF8, "application/json"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("too-short")]
    public async Task Login_SigningKeyMissingOrTooShort_Returns500(string? key)
    {
        _factory.SysConfig.SymmetricSecurityKey = key;

        var response = await Login(AdminId, FakeAuthRepository.Password);

        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        Assert.DoesNotContain("accessToken", await response.Content.ReadAsStringAsync(), StringComparison.OrdinalIgnoreCase);
    }
}
