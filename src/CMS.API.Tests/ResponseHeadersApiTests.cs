using System.Net;
using Microsoft.AspNetCore.Hosting;

namespace CMS.API.Tests;

/// <summary>Audit S-12: hardening headers on every response, and Swagger only in Development.</summary>
public class ResponseHeadersApiTests : IDisposable
{
    private readonly CmsApiFactory _factory = new();

    public void Dispose() => _factory.Dispose();

    private static void AssertHardened(HttpResponseMessage response, bool api)
    {
        Assert.Equal("nosniff", response.Headers.GetValues("X-Content-Type-Options").Single());
        Assert.Equal("DENY", response.Headers.GetValues("X-Frame-Options").Single());
        Assert.Equal("no-referrer", response.Headers.GetValues("Referrer-Policy").Single());
        if (api)
        {
            Assert.Contains("no-store", response.Headers.GetValues("Cache-Control").Single());
            Assert.Equal("default-src 'none'; frame-ancestors 'none'", response.Headers.GetValues("Content-Security-Policy").Single());
        }
    }

    [Theory]
    [InlineData("/api/partners", HttpStatusCode.OK)]
    [InlineData("/api/partners/999999", HttpStatusCode.NotFound)]
    [InlineData("/api/appUsers", HttpStatusCode.OK)]
    public async Task ApiResponses_CarryTheHeaders(string url, HttpStatusCode expected)
    {
        using var client = _factory.CreateClient();
        var response = await client.GetAsync(url);

        Assert.Equal(expected, response.StatusCode);
        AssertHardened(response, api: true);
    }

    [Fact]
    public async Task Unauthorized_AndLoginFailures_CarryTheHeaders()
    {
        using var anonymous = _factory.CreateAnonymousClient();

        var unauthorized = await anonymous.GetAsync("/api/partners");
        Assert.Equal(HttpStatusCode.Unauthorized, unauthorized.StatusCode);
        AssertHardened(unauthorized, api: true);

        var login = await anonymous.PostAsync("/api/Auth/login", new StringContent("{}", System.Text.Encoding.UTF8, "application/json"));
        AssertHardened(login, api: true);
    }

    [Fact]
    public async Task Swagger_IsServedInDevelopment_WithoutTheApiCsp()
    {
        using var client = _factory.CreateAnonymousClient();
        var response = await client.GetAsync("/swagger/index.html");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        AssertHardened(response, api: false);
        Assert.False(response.Headers.Contains("Content-Security-Policy"));
    }

    [Fact]
    public async Task Swagger_IsNotExposed_OutsideDevelopment()
    {
        using var production = _factory.WithWebHostBuilder(b => b.UseEnvironment("Production"));
        using var client = production.CreateClient();

        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/swagger/index.html")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/swagger/v1/swagger.json")).StatusCode);
    }
}
