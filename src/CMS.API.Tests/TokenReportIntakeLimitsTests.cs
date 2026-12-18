using System.Net;
using System.Net.Http.Json;
using CMS.API.Models;
using CMS.API.Security;

namespace CMS.API.Tests;

/// <summary>Limits on the anonymous token report intake (audit S-11).</summary>
public class TokenReportIntakeLimitsTests : IDisposable
{
    private const string Url = "/api/TokenReport";

    private readonly CmsApiFactory _factory = new();

    public void Dispose() => _factory.Dispose();

    private HttpClient KeyClient(string key = CmsApiFactory.TokenReportApiKey)
    {
        var client = _factory.CreateAnonymousClient();
        client.DefaultRequestHeaders.Add(ApiKeyAttribute.HeaderName, key);
        return client;
    }

    private static object Model(string name, long tokens = 1) =>
        new { model = name, inputTokens = tokens, cacheWriteTokens = 0, cacheReadTokens = 0, outputTokens = 0 };

    private static Dictionary<string, object?> Body(object[] models) => new()
    {
        ["sessionId"] = "sess-limits",
        ["userId"] = "dev@example.com",
        ["project"] = "owner/repo",
        ["endedAt"] = "2026-12-16T23:41:05+08:00",
        ["models"] = models,
    };

    [Fact]
    public async Task Submit_AtTheModelLimit_IsAccepted_AndOverItIsRejected()
    {
        using var client = KeyClient();

        var atLimit = Enumerable.Range(0, TokenReportRequest.MaxModels).Select(i => Model($"m{i}")).ToArray();
        Assert.Equal(HttpStatusCode.NoContent, (await client.PostAsJsonAsync(Url, Body(atLimit))).StatusCode);

        var overLimit = Enumerable.Range(0, TokenReportRequest.MaxModels + 1).Select(i => Model($"m{i}")).ToArray();
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync(Url, Body(overLimit))).StatusCode);
    }

    [Fact]
    public async Task Submit_TokenCountAtTheLimit_IsAccepted_AndOverItIsRejected()
    {
        using var client = KeyClient();

        Assert.Equal(HttpStatusCode.NoContent,
            (await client.PostAsJsonAsync(Url, Body([Model("m", TokenReportRequest.MaxTokens)]))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest,
            (await client.PostAsJsonAsync(Url, Body([Model("m", TokenReportRequest.MaxTokens + 1)]))).StatusCode);
    }

    [Fact]
    public async Task Submit_RepeatedWrongKeys_AreRefusedWith429_EvenForTheRightKeyLater()
    {
        using var wrong = KeyClient("not-the-key");
        for (var i = 0; i < LoginThrottle.MaxFailuresPerAccount; i++)
            Assert.Equal(HttpStatusCode.Unauthorized, (await wrong.PostAsJsonAsync(Url, Body([Model("m")]))).StatusCode);

        var blocked = await wrong.PostAsJsonAsync(Url, Body([Model("m")]));
        Assert.Equal(HttpStatusCode.TooManyRequests, blocked.StatusCode);
        Assert.True(blocked.Headers.Contains("Retry-After"));

        using var right = KeyClient();
        Assert.Equal(HttpStatusCode.TooManyRequests, (await right.PostAsJsonAsync(Url, Body([Model("m")]))).StatusCode);
    }

    [Fact]
    public async Task Submit_WrongKeysBelowTheLimit_DoNotBlockTheRightKey()
    {
        using var wrong = KeyClient("not-the-key");
        for (var i = 0; i < LoginThrottle.MaxFailuresPerAccount - 1; i++)
            await wrong.PostAsJsonAsync(Url, Body([Model("m")]));

        using var right = KeyClient();
        Assert.Equal(HttpStatusCode.NoContent, (await right.PostAsJsonAsync(Url, Body([Model("m")]))).StatusCode);
    }

    [Fact]
    public async Task Submit_WrongKeyFailures_DoNotCountAgainstSignIn()
    {
        using var wrong = KeyClient("not-the-key");
        for (var i = 0; i < LoginThrottle.MaxFailuresPerAccount + 1; i++)
            await wrong.PostAsJsonAsync(Url, Body([Model("m")]));

        using var anonymous = _factory.CreateAnonymousClient();
        var login = await anonymous.PostAsJsonAsync("/api/Auth/login", new { userId = "admin@example.com", password = FakeAuthRepository.Password });
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);
    }
}
