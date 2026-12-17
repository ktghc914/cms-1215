using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using CMS.API.Models;
using CMS.API.Security;

namespace CMS.API.Tests;

/// <summary>GET /api/TokenReport/daily and /filters: Admin-only read side of the token usage report.</summary>
public class TokenReportQueryApiTests : IDisposable
{
    private const string Daily = "/api/TokenReport/daily";
    private const string Filters = "/api/TokenReport/filters";

    private readonly CmsApiFactory _factory = new();

    public TokenReportQueryApiTests()
    {
        _factory.TokenUsage.Daily.AddRange(
        [
            Row("2026-12-01", "a@x.com", "o/one", "opus", 100, 10, 1000, 50, 1.5m),
            Row("2026-12-10", "a@x.com", "o/two", "sonnet", 200, 20, 2000, 60, 2.25m),
            Row("2026-12-15", "b@x.com", "o/one", "newmodel", 300, 30, 3000, 70, null),
            Row("2026-11-30", "b@x.com", "o/two", "opus", 400, 40, 4000, 80, null),
        ]);
    }

    public void Dispose() => _factory.Dispose();

    private static TokenUsageDailyRow Row(string date, string user, string project, string model,
        long i, long cw, long cr, long o, decimal? cost) => new()
    {
        ReportDate = DateOnly.Parse(date), UserId = user, Project = project, Model = model,
        InputTokens = i, CacheWriteTokens = cw, CacheReadTokens = cr, OutputTokens = o, Cost = cost,
    };

    private HttpClient ClientWithRoles(params string[] roles)
    {
        var client = _factory.CreateAnonymousClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer",
            JwtTokenService.CreateToken(
                new AuthUser { UserId = "someone@example.com", UserName = "Someone", RoleIds = [.. roles] },
                FakeSysConfigRepository.TestSymmetricSecurityKey, DateTime.UtcNow));
        return client;
    }

    [Theory]
    [InlineData(Daily)]
    [InlineData(Filters)]
    public async Task Admin_Gets200(string url)
    {
        using var client = _factory.CreateClient();
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync(url)).StatusCode);
    }

    [Fact]
    public async Task Daily_FromAfterTo_Returns400()
    {
        using var client = _factory.CreateClient();

        var response = await client.GetAsync($"{Daily}?from=2026-12-10&to=2026-12-01");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Theory]
    [InlineData(Daily)]
    [InlineData(Filters)]
    public async Task NonAdmin_Gets403(string url)
    {
        using var client = ClientWithRoles("User");
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync(url)).StatusCode);
    }

    [Theory]
    [InlineData(Daily)]
    [InlineData(Filters)]
    public async Task NoToken_Gets401(string url)
    {
        using var client = _factory.CreateAnonymousClient();
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync(url)).StatusCode);
    }

    [Fact]
    public async Task Daily_NoFilters_ReturnsEveryRowWithTotals()
    {
        using var client = _factory.CreateClient();

        var report = (await client.GetFromJsonAsync<TokenUsageReport>(Daily))!;

        Assert.Equal(4, report.Rows.Count);
        Assert.Equal(1000, report.Totals.InputTokens);
        Assert.Equal(100, report.Totals.CacheWriteTokens);
        Assert.Equal(10000, report.Totals.CacheReadTokens);
        Assert.Equal(260, report.Totals.OutputTokens);
        Assert.Equal(3.75m, report.Totals.Cost);
        Assert.Equal(2, report.Totals.NoPriceRows);
    }

    [Fact]
    public async Task Daily_DateRange_IsInclusive()
    {
        using var client = _factory.CreateClient();

        var report = (await client.GetFromJsonAsync<TokenUsageReport>($"{Daily}?from=2026-12-01&to=2026-12-10"))!;

        Assert.Equal(["o/one", "o/two"], report.Rows.Select(r => r.Project));
        Assert.Equal(300, report.Totals.InputTokens);
        Assert.Equal(3.75m, report.Totals.Cost);
        Assert.Equal(0, report.Totals.NoPriceRows);
    }

    [Fact]
    public async Task Daily_UserProjectAndModelFilters_AreApplied()
    {
        using var client = _factory.CreateClient();

        var byUser = (await client.GetFromJsonAsync<TokenUsageReport>($"{Daily}?userId=b@x.com"))!;
        var byProject = (await client.GetFromJsonAsync<TokenUsageReport>($"{Daily}?project=o/one"))!;
        var byModel = (await client.GetFromJsonAsync<TokenUsageReport>($"{Daily}?model=opus"))!;
        var combined = (await client.GetFromJsonAsync<TokenUsageReport>($"{Daily}?userId=b@x.com&project=o/two&model=opus"))!;

        Assert.Equal(2, byUser.Rows.Count);
        Assert.Equal(2, byProject.Rows.Count);
        Assert.Equal(2, byModel.Rows.Count);
        var only = Assert.Single(combined.Rows);
        Assert.Equal(DateOnly.Parse("2026-11-30"), only.ReportDate);
    }

    [Fact]
    public async Task Daily_AllRowsUnpriced_CostTotalIsZeroAndCountsThem()
    {
        using var client = _factory.CreateClient();

        var report = (await client.GetFromJsonAsync<TokenUsageReport>($"{Daily}?model=newmodel"))!;

        Assert.Equal(0m, report.Totals.Cost);
        Assert.Equal(1, report.Totals.NoPriceRows);
        Assert.Null(report.Rows[0].Cost);
    }

    [Fact]
    public async Task Filters_ReturnDistinctSortedValues()
    {
        using var client = _factory.CreateClient();

        var filters = (await client.GetFromJsonAsync<TokenUsageFilters>(Filters))!;

        Assert.Equal(["a@x.com", "b@x.com"], filters.UserIds);
        Assert.Equal(["o/one", "o/two"], filters.Projects);
        Assert.Equal(["newmodel", "opus", "sonnet"], filters.Models);
    }
}
