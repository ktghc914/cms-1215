using System.Net;
using Microsoft.AspNetCore.Hosting;

namespace CMS.API.Tests;

public class TransportSecurityApiTests(CmsApiFactory factory) : IClassFixture<CmsApiFactory>
{
    private static readonly Uri PublicHttps = new("https://cms.example.test");

    [Fact]
    public async Task Production_HttpsResponse_CarriesStrictTransportSecurity()
    {
        using var production = factory.WithWebHostBuilder(b => b.UseEnvironment("Production"));
        using var client = production.CreateClient(new() { BaseAddress = PublicHttps });

        client.DefaultRequestHeaders.Authorization = null;
        var response = await client.GetAsync("/api/courses");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.True(response.Headers.TryGetValues("Strict-Transport-Security", out var values));
        Assert.Contains("max-age=", values!.Single());
    }

    [Fact]
    public async Task Development_Response_DoesNotSendStrictTransportSecurity()
    {
        using var development = factory.WithWebHostBuilder(b => b.UseEnvironment("Development"));
        using var client = development.CreateClient(new() { BaseAddress = PublicHttps });

        client.DefaultRequestHeaders.Authorization = null;
        var response = await client.GetAsync("/api/courses");

        Assert.False(response.Headers.Contains("Strict-Transport-Security"));
    }

    [Fact]
    public async Task Production_PlainHttpResponse_DoesNotSendStrictTransportSecurity()
    {
        using var production = factory.WithWebHostBuilder(b => b.UseEnvironment("Production"));
        using var client = production.CreateClient(new() { BaseAddress = new Uri("http://cms.example.test"), AllowAutoRedirect = false });

        client.DefaultRequestHeaders.Authorization = null;
        var response = await client.GetAsync("/api/courses");

        Assert.False(response.Headers.Contains("Strict-Transport-Security"));
    }
}
