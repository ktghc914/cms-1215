using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using CMS.API.Security;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Configuration;

namespace CMS.API.Tests;

public class TokenReportApiTests : IDisposable
{
    private const string Url = "/api/TokenReport";

    private readonly CmsApiFactory _factory = new();

    public void Dispose() => _factory.Dispose();

    private static Dictionary<string, object?> Valid() => new()
    {
        ["sessionId"] = "sess-1",
        ["userId"] = "dev@example.com",
        ["project"] = "owner/repo",
        ["endedAt"] = "2026-12-16T23:41:05+08:00",
        ["models"] = new object[]
        {
            new { model = "claude-opus-5-5", inputTokens = 10, cacheWriteTokens = 20, cacheReadTokens = 30, outputTokens = 40 },
        },
    };

    private static Dictionary<string, object?> Valid(string key, object? value)
    {
        var body = Valid();
        body[key] = value;
        return body;
    }

    private HttpClient KeyClient(string? key = CmsApiFactory.TokenReportApiKey)
    {
        var client = _factory.CreateAnonymousClient();
        if (key is not null) client.DefaultRequestHeaders.Add(ApiKeyAttribute.HeaderName, key);
        return client;
    }

    // ---- API key ----

    [Fact]
    public async Task Submit_CorrectKeyAndNoJwt_Returns204AndStores()
    {
        using var client = KeyClient();

        var response = await client.PostAsJsonAsync(Url, Valid());

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        var session = Assert.Single(_factory.TokenUsage.Sessions);
        Assert.Equal("sess-1", session.SessionId);
        Assert.Equal("owner/repo", session.Project);
        var model = Assert.Single(session.Models);
        Assert.Equal((10, 20, 30, 40),
            (model.InputTokens, model.CacheWriteTokens, model.CacheReadTokens, model.OutputTokens));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("wrong-key")]
    [InlineData("")]
    public async Task Submit_MissingOrWrongKey_Returns401AndStoresNothing(string? key)
    {
        using var client = KeyClient(key);

        var response = await client.PostAsJsonAsync(Url, Valid());

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Equal(0, _factory.TokenUsage.SaveCalls);
    }

    [Fact]
    public async Task Submit_WrongKeyWithInvalidBody_Returns401Not400()
    {
        using var client = KeyClient("wrong-key");

        var response = await client.PostAsJsonAsync(Url, new { });

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Submit_JwtAloneWithoutKey_Returns401()
    {
        using var client = _factory.CreateClient();   // Admin Bearer token, no X-Api-Key

        var response = await client.PostAsJsonAsync(Url, Valid());

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    public async Task Submit_ServerKeyNotConfigured_Returns500(string? serverKey)
    {
        using var factory = _factory.WithWebHostBuilder(b => b.ConfigureAppConfiguration((_, config) =>
            config.AddInMemoryCollection(new Dictionary<string, string?> { ["TokenReport:ApiKey"] = serverKey })));
        using var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = null;
        client.DefaultRequestHeaders.Add(ApiKeyAttribute.HeaderName, "anything");

        var response = await client.PostAsJsonAsync(Url, Valid());

        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        Assert.Equal(0, _factory.TokenUsage.SaveCalls);
    }

    // ---- validation: every case is a 400 ProblemDetails and stores nothing ----

    public static TheoryData<string, string, object?> InvalidFields => new()
    {
        { "endedAt no offset", "endedAt", "2026-12-16T23:41:05" },
        { "endedAt date only", "endedAt", "2026-12-16" },
        { "endedAt garbage", "endedAt", "yesterday" },
        { "endedAt blank", "endedAt", "" },
        { "blank sessionId", "sessionId", "  " },
        { "blank project", "project", "" },
        { "sessionId too long", "sessionId", new string('s', 101) },
        { "project too long", "project", new string('p', 201) },
        { "userId without @", "userId", "dev.example.com" },
        { "userId too long", "userId", new string('u', 320) + "@x.com" },
        { "blank userId", "userId", " " },
        { "empty models", "models", Array.Empty<object>() },
        { "null models", "models", null },
        { "blank model", "models", new object[] { new { model = " ", inputTokens = 1, cacheWriteTokens = 0, cacheReadTokens = 0, outputTokens = 0 } } },
        { "model too long", "models", new object[] { new { model = new string('m', 101), inputTokens = 1, cacheWriteTokens = 0, cacheReadTokens = 0, outputTokens = 0 } } },
        { "negative input", "models", new object[] { new { model = "m", inputTokens = -1, cacheWriteTokens = 0, cacheReadTokens = 0, outputTokens = 0 } } },
        { "negative cacheWrite", "models", new object[] { new { model = "m", inputTokens = 0, cacheWriteTokens = -1, cacheReadTokens = 0, outputTokens = 0 } } },
        { "negative cacheRead", "models", new object[] { new { model = "m", inputTokens = 0, cacheWriteTokens = 0, cacheReadTokens = -1, outputTokens = 0 } } },
        { "negative output", "models", new object[] { new { model = "m", inputTokens = 0, cacheWriteTokens = 0, cacheReadTokens = 0, outputTokens = -5 } } },
        { "same model twice", "models", new object[]
            {
                new { model = "m", inputTokens = 1, cacheWriteTokens = 0, cacheReadTokens = 0, outputTokens = 0 },
                new { model = "m", inputTokens = 2, cacheWriteTokens = 0, cacheReadTokens = 0, outputTokens = 0 },
            } },
        { "null model entry", "models", new object?[] { null } },
    };

    [Theory]
    [MemberData(nameof(InvalidFields))]
    public async Task Submit_InvalidPayload_Returns400ProblemDetails(string _, string field, object? value)
    {
        using var client = KeyClient();

        var response = await client.PostAsJsonAsync(Url, Valid(field, value));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await response.Content.ReadFromJsonAsync<ValidationProblemDetails>();
        Assert.Equal(400, problem!.Status);
        Assert.Equal(0, _factory.TokenUsage.SaveCalls);
    }

    [Theory]
    [InlineData("Foo", "foo")]
    [InlineData("Foo", "Foo ")]
    public async Task Submit_ModelsDifferingOnlyByCaseOrTrailingSpace_Returns400(string a, string b)
    {
        using var client = KeyClient();
        var body = Valid("models", new object[]
        {
            new { model = a, inputTokens = 1, cacheWriteTokens = 0, cacheReadTokens = 0, outputTokens = 0 },
            new { model = b, inputTokens = 2, cacheWriteTokens = 0, cacheReadTokens = 0, outputTokens = 0 },
        });

        var response = await client.PostAsJsonAsync(Url, body);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(0, _factory.TokenUsage.SaveCalls);
    }

    [Fact]
    public async Task Submit_ModelName_IsStoredTrimmed()
    {
        using var client = KeyClient();
        var body = Valid("models", new object[] { new { model = "  claude-opus-5-5 ", inputTokens = 1, cacheWriteTokens = 0, cacheReadTokens = 0, outputTokens = 0 } });

        Assert.Equal(HttpStatusCode.NoContent, (await client.PostAsJsonAsync(Url, body)).StatusCode);

        Assert.Equal("claude-opus-5-5", Assert.Single(Assert.Single(_factory.TokenUsage.Sessions).Models).Model);
    }

    [Theory]
    [InlineData("9999-12-31T23:59:59Z")]
    [InlineData("0001-01-01T00:00:00Z")]
    [InlineData("2000-01-01T00:00:00+08:00")]
    public async Task Submit_EndedAtFarOutsideWindow_Returns400(string endedAt)
    {
        using var client = KeyClient();

        var response = await client.PostAsJsonAsync(Url, Valid("endedAt", endedAt));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(0, _factory.TokenUsage.SaveCalls);
    }

    [Fact]
    public async Task Submit_EndedAtMoreThanADayAhead_Returns400_ButHoursAheadIsAccepted()
    {
        using var client = KeyClient();

        var tooFar = DateTimeOffset.UtcNow.AddDays(2).ToString("o");
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync(Url, Valid("endedAt", tooFar))).StatusCode);

        var slightlyAhead = DateTimeOffset.UtcNow.AddHours(3).ToString("o");
        Assert.Equal(HttpStatusCode.NoContent, (await client.PostAsJsonAsync(Url, Valid("endedAt", slightlyAhead))).StatusCode);
    }

    [Fact]
    public async Task Submit_BodyOverOneMegabyte_IsRejected()
    {
        using var client = KeyClient();
        var body = Valid("project", new string("p"[0], 2 * 1024 * 1024));

        var response = await client.PostAsJsonAsync(Url, body);

        Assert.True(response.StatusCode is HttpStatusCode.RequestEntityTooLarge or HttpStatusCode.BadRequest,
            $"expected 413/400, got {(int)response.StatusCode}");
        Assert.Equal(0, _factory.TokenUsage.SaveCalls);
    }

    [Fact]
    public async Task Submit_ZeroCountsAreAllowed()
    {
        using var client = KeyClient();
        var body = Valid("models", new object[] { new { model = "m", inputTokens = 0, cacheWriteTokens = 0, cacheReadTokens = 0, outputTokens = 0 } });

        Assert.Equal(HttpStatusCode.NoContent, (await client.PostAsJsonAsync(Url, body)).StatusCode);
    }

    // ---- normalization ----

    [Fact]
    public async Task Submit_UserId_IsTrimmedAndLowercased()
    {
        using var client = KeyClient();

        var response = await client.PostAsJsonAsync(Url, Valid("userId", "  Dev.User@Example.COM "));

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal("dev.user@example.com", Assert.Single(_factory.TokenUsage.Sessions).UserId);
    }

    // ---- ReportDate is the Asia/Taipei date of endedAt ----

    [Theory]
    [InlineData("2026-12-16T20:00:00+00:00", "2026-12-17")]   // 04:00 next day in Taipei
    [InlineData("2026-12-16T15:59:59+00:00", "2026-12-16")]   // 23:59:59 in Taipei
    [InlineData("2026-12-16T16:00:00Z", "2026-12-17")]        // exactly Taipei midnight
    [InlineData("2026-12-16T23:41:05+08:00", "2026-12-16")]
    [InlineData("2026-12-17T00:30:00+08:00", "2026-12-17")]
    [InlineData("2026-12-16T12:00:00-05:00", "2026-12-17")]   // 01:00 next day in Taipei
    public async Task Submit_ReportDate_IsDerivedInTaipei(string endedAt, string expectedDate)
    {
        using var client = KeyClient();

        var response = await client.PostAsJsonAsync(Url, Valid("endedAt", endedAt));

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal(DateOnly.Parse(expectedDate), Assert.Single(_factory.TokenUsage.Sessions).ReportDate);
    }

    [Fact]
    public async Task Submit_ClientSentReportDate_IsIgnored()
    {
        using var client = KeyClient();
        var body = Valid();
        body["reportDate"] = "2020-01-01";

        await client.PostAsJsonAsync(Url, body);

        Assert.Equal(new DateOnly(2026, 12, 16), Assert.Single(_factory.TokenUsage.Sessions).ReportDate);
    }

    // ---- replace / stale ----

    [Fact]
    public async Task Submit_SameSessionAgain_ReplacesIt()
    {
        using var client = KeyClient();
        await client.PostAsJsonAsync(Url, Valid());

        var newer = Valid("endedAt", "2026-12-17T09:00:00+08:00");
        newer["models"] = new object[] { new { model = "claude-opus-5-5", inputTokens = 99, cacheWriteTokens = 0, cacheReadTokens = 0, outputTokens = 0 } };
        var response = await client.PostAsJsonAsync(Url, newer);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        var session = Assert.Single(_factory.TokenUsage.Sessions);
        Assert.Equal(new DateOnly(2026, 12, 17), session.ReportDate);
        Assert.Equal(99, Assert.Single(session.Models).InputTokens);
    }

    [Fact]
    public async Task Submit_StaleReport_Returns200AndChangesNothing()
    {
        using var client = KeyClient();
        await client.PostAsJsonAsync(Url, Valid());

        var older = Valid("endedAt", "2026-12-16T10:00:00+08:00");
        older["models"] = new object[] { new { model = "other", inputTokens = 1, cacheWriteTokens = 1, cacheReadTokens = 1, outputTokens = 1 } };
        var response = await client.PostAsJsonAsync(Url, older);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var session = Assert.Single(_factory.TokenUsage.Sessions);
        Assert.Equal("claude-opus-5-5", Assert.Single(session.Models).Model);
        Assert.Equal(DateTimeOffset.Parse("2026-12-16T23:41:05+08:00"), session.EndedAt);
    }

    [Fact]
    public async Task Submit_SameEndedAtTwice_IsNotStale()
    {
        using var client = KeyClient();
        await client.PostAsJsonAsync(Url, Valid());

        Assert.Equal(HttpStatusCode.NoContent, (await client.PostAsJsonAsync(Url, Valid())).StatusCode);
    }
}
