using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using CMS.API.Models;
using CMS.API.Security;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;

namespace CMS.API.Tests;

/// <summary>Signing key source (audit S-06): a key from configuration wins over the database one.</summary>
public class SigningKeySourceTests
{
    private const string ConfiguredKey = "configured-signing-key-0123456789abcdef";

    private static WebApplicationFactory<Program> WithConfiguredKey(CmsApiFactory baseFactory, string? key) =>
        baseFactory.WithWebHostBuilder(builder => builder.ConfigureAppConfiguration((_, config) =>
            config.AddInMemoryCollection(new Dictionary<string, string?> { [SigningKeyProvider.ConfigurationName] = key })));

    private static HttpClient Anonymous(WebApplicationFactory<Program> factory)
    {
        var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = null;
        return client;
    }

    [Fact]
    public async Task ConfiguredKey_SignsAndValidates_AndDatabaseKeyTokensAreRejected()
    {
        using var baseFactory = new CmsApiFactory();
        var databaseToken = baseFactory.CreateToken();
        using var factory = WithConfiguredKey(baseFactory, ConfiguredKey);
        var client = Anonymous(factory);

        var login = await client.PostAsJsonAsync("/api/Auth/login", new LoginRequest { UserId = "admin@example.com", Password = FakeAuthRepository.Password });
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);
        var body = await login.Content.ReadFromJsonAsync<LoginResponse>();

        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", body!.AccessToken);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/AppUsers")).StatusCode);

        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", databaseToken);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/AppUsers")).StatusCode);
    }

    [Fact]
    public async Task ConfiguredKey_NeedsNoDatabaseKey()
    {
        using var baseFactory = new CmsApiFactory();
        baseFactory.SysConfig.SymmetricSecurityKey = null;
        using var factory = WithConfiguredKey(baseFactory, ConfiguredKey);

        var login = await Anonymous(factory).PostAsJsonAsync("/api/Auth/login",
            new LoginRequest { UserId = "admin@example.com", Password = FakeAuthRepository.Password });

        Assert.Equal(HttpStatusCode.OK, login.StatusCode);
    }

    [Fact]
    public async Task TooShortConfiguredKey_IsIgnored_AndTheDatabaseKeyApplies()
    {
        using var baseFactory = new CmsApiFactory();
        var databaseToken = baseFactory.CreateToken();
        using var factory = WithConfiguredKey(baseFactory, "short");
        var client = Anonymous(factory);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", databaseToken);

        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/AppUsers")).StatusCode);
    }
}
