using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using CMS.API.Models;
using CMS.API.Security;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace CMS.API.Tests;

/// <summary>GET /api/TokenReport/summary: Admin-only dashboard summary over the daily rollup.</summary>
public class TokenReportSummaryApiTests : IDisposable
{
    private const string Url = "/api/TokenReport/summary";

    // 2026-12-18 12:00 in Taipei: the default window is 2026-12-12..18, the previous one 2026-12-05..11.
    private static readonly DateTimeOffset Noon = new(2026, 12, 18, 4, 0, 0, TimeSpan.Zero);

    private readonly CmsApiFactory _factory = new();

    public TokenReportSummaryApiTests()
    {
        _factory.TokenUsage.Daily.AddRange(
        [
            Row("2026-11-01", "a@x.com", "o/one", "opus", 1m),
            Row("2026-12-06", "a@x.com", "o/one", "opus", 10m),
            Row("2026-12-13", "a@x.com", "o/one", "opus", 15m),
            Row("2026-12-14", "b@x.com", "o/two", "sonnet", 5m),
        ]);
    }

    public void Dispose() => _factory.Dispose();

    private static TokenUsageDailyRow Row(string date, string user, string project, string model, decimal? cost) => new()
    {
        ReportDate = DateOnly.Parse(date), UserId = user, Project = project, Model = model,
        InputTokens = 100, CacheWriteTokens = 10, CacheReadTokens = 1000, OutputTokens = 5, Cost = cost,
    };

    private HttpClient ClientAt(DateTimeOffset now)
    {
        var client = _factory.WithWebHostBuilder(b => b.ConfigureServices(services =>
        {
            services.RemoveAll<TimeProvider>();
            services.AddSingleton<TimeProvider>(new FixedClock(now));
        })).CreateClient();
        return client;
    }

    private HttpClient ClientWithRoles(params string[] roles)
    {
        var client = _factory.CreateAnonymousClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer",
            JwtTokenService.CreateToken(
                new AuthUser { UserId = "someone@example.com", UserName = "Someone", RoleIds = [.. roles] },
                FakeSysConfigRepository.TestSymmetricSecurityKey, DateTime.UtcNow));
        return client;
    }

    private static async Task<TokenSummary> Get(HttpClient client, string query = "")
    {
        var response = await client.GetAsync(Url + query);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<TokenSummary>())!;
    }

    private static async Task<string> BadRequestMessage(HttpClient client, string query)
    {
        var response = await client.GetAsync(Url + query);
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = (await response.Content.ReadFromJsonAsync<ValidationProblemDetails>())!;
        return string.Join(" ", problem.Errors.SelectMany(e => e.Value));
    }

    // ---- access ----

    [Fact]
    public async Task Admin_Gets200()
    {
        using var client = ClientAt(Noon);

        var summary = await Get(client);

        Assert.Equal(new DateOnly(2026, 12, 18), summary.Today);
    }

    [Fact]
    public async Task NonAdmin_Gets403()
    {
        using var client = ClientWithRoles("User");

        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync(Url)).StatusCode);
    }

    [Fact]
    public async Task Anonymous_Gets401()
    {
        using var client = _factory.CreateAnonymousClient();

        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync(Url)).StatusCode);
    }

    [Fact]
    public async Task RestrictedToken_Gets403()
    {
        using var client = _factory.CreateAnonymousClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer",
            JwtTokenService.CreateRestrictedToken(CmsApiFactory.TestUser, FakeSysConfigRepository.TestSymmetricSecurityKey, DateTime.UtcNow));

        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync(Url)).StatusCode);
    }

    // ---- windows ----

    [Fact]
    public async Task NoDates_UsesTheLastSevenDaysEndingTodayAndTheSevenBefore()
    {
        using var client = ClientAt(Noon);

        var s = await Get(client);

        Assert.Equal(new DateOnly(2026, 12, 12), s.Current.From);
        Assert.Equal(new DateOnly(2026, 12, 18), s.Current.To);
        Assert.Equal(new DateOnly(2026, 12, 5), s.Previous.From);
        Assert.Equal(new DateOnly(2026, 12, 11), s.Previous.To);
        Assert.Equal(20m, s.Current.Cost);
        Assert.Equal(10m, s.Previous.Cost);
        Assert.Equal(new DateOnly(2026, 12, 14), s.LatestReportedDate);
    }

    [Theory]
    [InlineData("2026-12-17T15:59:59Z", "2026-12-17")]   // 23:59:59 in Taipei: still the 17th
    [InlineData("2026-12-17T16:00:00Z", "2026-12-18")]   // 00:00:00 in Taipei: the 18th
    public async Task Today_FollowsTheTaipeiDayBoundary(string utc, string expectedToday)
    {
        using var client = ClientAt(DateTimeOffset.Parse(utc));

        var s = await Get(client);

        Assert.Equal(DateOnly.Parse(expectedToday), s.Today);
        Assert.Equal(DateOnly.Parse(expectedToday), s.Current.To);
    }

    [Fact]
    public async Task OnlyFrom_EndsToday()
    {
        using var client = ClientAt(Noon);

        var s = await Get(client, "?from=2026-12-10");

        Assert.Equal(new DateOnly(2026, 12, 10), s.Current.From);
        Assert.Equal(new DateOnly(2026, 12, 18), s.Current.To);
        Assert.Equal(new DateOnly(2026, 12, 1), s.Previous.From);   // the 9 days 12-01..12-09 right before
    }

    [Fact]
    public async Task OnlyFrom_InTheFuture_Returns400_NamingTheDefaultedTo()
    {
        using var client = ClientAt(Noon);

        var message = await BadRequestMessage(client, "?from=2027-01-05");

        Assert.Contains("from 2027-01-05 is after to 2026-12-18", message);
        Assert.Contains("to defaulted to today, Asia/Taipei", message);
    }

    [Fact]
    public async Task OnlyTo_StartsSixDaysEarlier()
    {
        using var client = ClientAt(Noon);

        var s = await Get(client, "?to=2026-12-10");

        Assert.Equal(new DateOnly(2026, 12, 4), s.Current.From);
        Assert.Equal(new DateOnly(2026, 12, 10), s.Current.To);
    }

    [Fact]
    public async Task FromAfterTo_Returns400()
    {
        using var client = ClientAt(Noon);

        var message = await BadRequestMessage(client, "?from=2026-12-10&to=2026-12-01");

        Assert.Contains("from 2026-12-10 is after to 2026-12-01", message);
        Assert.DoesNotContain("defaulted", message);
    }

    [Fact]
    public async Task Range_Of366Days_IsAccepted_And367Rejected()
    {
        using var client = ClientAt(Noon);

        var ok = await Get(client, "?from=2025-12-18&to=2026-12-18");               // both ends inclusive: 366 days
        Assert.Equal(366, ok.Current.Daily.Count);

        var message = await BadRequestMessage(client, "?from=2025-12-17&to=2026-12-18");
        Assert.Contains("Range is 367 days; maximum is 366", message);
        Assert.Contains("Move from to 2025-12-18 or later", message);
    }

    [Theory]
    [InlineData("?from=1999-12-31&to=2026-12-18")]
    [InlineData("?from=2026-12-01&to=2101-01-01")]
    public async Task DatesOutsideTheSupportedYears_Return400_BeforeAnyDateArithmetic(string query)
    {
        using var client = ClientAt(Noon);

        var message = await BadRequestMessage(client, query);

        Assert.Contains("is outside 2000-01-01..2100-12-31", message);
    }

    // ---- filters ----

    [Fact]
    public async Task Filters_NarrowTheWindows_IgnoringCase()
    {
        using var client = ClientAt(Noon);

        var s = await Get(client, "?userId=A@X.COM&project=O/ONE&model=Opus");

        Assert.Equal(15m, s.Current.Cost);
        Assert.Equal(10m, s.Previous.Cost);
        Assert.True(s.HasHistory);
    }

    [Fact]
    public async Task UserFilter_DecidesHistory_NotTheProjectFilter()
    {
        using var client = ClientAt(Noon);

        // b@x.com has only one row, in the current window: no history for that user.
        var s = await Get(client, "?userId=b@x.com");

        Assert.False(s.HasHistory);
        Assert.Equal("no-history", s.Comparison.Reason);
    }

    [Fact]
    public async Task NoRows_ReturnsAnEmptyButValidSummary()
    {
        _factory.TokenUsage.Daily.Clear();
        using var client = ClientAt(Noon);

        var s = await Get(client);

        Assert.Equal(0m, s.Current.Cost);
        Assert.Null(s.LatestReportedDate);
        Assert.Empty(s.ByModel);
    }

    private sealed class FixedClock(DateTimeOffset now) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => now;
    }
}
