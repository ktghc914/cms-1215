using System.Net;
using System.Net.Http.Headers;
using System.Security.Claims;
using System.Text;
using CMS.API.Security;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

namespace CMS.API.Tests;

/// <summary>Token validation settings (audit S-06): issuer, audience and a short clock skew are enforced.</summary>
public class TokenValidationSettingsTests : IDisposable
{
    private readonly CmsApiFactory _factory = new();

    public void Dispose() => _factory.Dispose();

    private string Mint(string? issuer, string? audience, TimeSpan? age = null)
    {
        var now = DateTime.UtcNow - (age ?? TimeSpan.Zero);
        return new JsonWebTokenHandler().CreateToken(new SecurityTokenDescriptor
        {
            Subject = new ClaimsIdentity([new Claim("sub", CmsApiFactory.TestUser.UserId), new Claim("role", "Admin"), new Claim("role", "User")]),
            IssuedAt = now,
            NotBefore = now,
            Expires = now + JwtTokenService.Lifetime,
            Issuer = issuer,
            Audience = audience,
            SigningCredentials = new SigningCredentials(
                new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_factory.SysConfig.SymmetricSecurityKey!)), SecurityAlgorithms.HmacSha256),
        });
    }

    private async Task<HttpStatusCode> Call(string token)
    {
        using var client = _factory.CreateAnonymousClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return (await client.GetAsync("/api/menu/mine")).StatusCode;
    }

    [Fact]
    public async Task Token_WithTheExpectedIssuerAndAudience_IsAccepted() =>
        Assert.Equal(HttpStatusCode.OK, await Call(Mint(JwtTokenService.Issuer, JwtTokenService.Audience)));

    [Theory]
    [InlineData(null, "cms-ui")]
    [InlineData("cms-api", null)]
    [InlineData("someone-else", "cms-ui")]
    [InlineData("cms-api", "another-app")]
    public async Task Token_WithMissingOrWrongIssuerOrAudience_IsRejected(string? issuer, string? audience) =>
        Assert.Equal(HttpStatusCode.Unauthorized, await Call(Mint(issuer, audience)));

    [Fact]
    public async Task Token_ExpiredByMoreThanTheSkew_IsRejected_ButAFewSecondsIsTolerated()
    {
        Assert.Equal(HttpStatusCode.Unauthorized,
            await Call(Mint(JwtTokenService.Issuer, JwtTokenService.Audience, JwtTokenService.Lifetime + TimeSpan.FromMinutes(2))));
        Assert.Equal(HttpStatusCode.OK,
            await Call(Mint(JwtTokenService.Issuer, JwtTokenService.Audience, JwtTokenService.Lifetime + TimeSpan.FromSeconds(20))));
    }

    [Fact]
    public void IssuedTokens_CarryTheIssuerAndAudience()
    {
        var token = new JsonWebToken(_factory.CreateToken());

        Assert.Equal(JwtTokenService.Issuer, token.Issuer);
        Assert.Contains(JwtTokenService.Audience, token.Audiences);
    }
}
