using System.Globalization;
using System.Text.RegularExpressions;
using CMS.API.Models;
using CMS.API.Reporting;
using CMS.API.Repositories;
using CMS.API.Security;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace CMS.API.Controllers;

/// <summary>
/// Agent token usage report. The POST is the second anonymous action in the API (ADR 0001): it is gated by the
/// shared <c>X-Api-Key</c> instead of a JWT, because it is called from a Claude Code hook on developer machines.
/// </summary>
[ApiController]
[Route("api/TokenReport")]
public partial class TokenReportController(ITokenUsageRepository repository, TimeProvider clock) : ControllerBase
{
    private const long MaxBodyBytes = 1024 * 1024;
    private const int MaxSummaryDays = 366;
    private static readonly DateOnly MinSummaryDate = new(2000, 1, 1);
    private static readonly DateOnly MaxSummaryDate = new(2100, 12, 31);

    // ISO 8601 date-time that ends in Z or a ±hh:mm / ±hhmm / ±hh offset.
    [GeneratedRegex(@"^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}(:?\d{2})?)$", RegexOptions.IgnoreCase)]
    private static partial Regex OffsetDateTime();

    /// <summary>
    /// Records one session's usage. 204 when stored (replacing any earlier report of the session), 200 with no
    /// change when the report is older than the stored one, 400 on invalid input, 401 / 500 from the key check.
    /// </summary>
    [HttpPost]
    [AllowAnonymous]
    [ApiKey]
    [RequestSizeLimit(MaxBodyBytes)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> Submit([FromBody] TokenReportRequest request)
    {
        if (request.Models.Any(m => m is null))
        {
            ModelState.AddModelError(nameof(request.Models), "Models must not contain null entries.");
            return ValidationProblem(ModelState);
        }

        var userId = request.UserId.Trim().ToLowerInvariant();
        if (!userId.Contains('@'))
            ModelState.AddModelError(nameof(request.UserId), "UserId must be an e-mail address (contain '@').");
        else if (userId.Length > TokenReportRequest.UserIdMaxLength)
            ModelState.AddModelError(nameof(request.UserId), $"UserId must be at most {TokenReportRequest.UserIdMaxLength} characters.");

        DateTimeOffset? endedAt = null;
        var rawEndedAt = request.EndedAt.Trim();
        if (!OffsetDateTime().IsMatch(rawEndedAt)
            || !DateTimeOffset.TryParse(rawEndedAt, CultureInfo.InvariantCulture, DateTimeStyles.None, out var parsed))
            ModelState.AddModelError(nameof(request.EndedAt), "EndedAt must be ISO 8601 with a UTC offset, e.g. 2026-12-16T23:41:05+08:00.");
        else
        {
            var now = DateTimeOffset.UtcNow;
            if (parsed < now.AddYears(-5) || parsed > now.AddDays(1))
                ModelState.AddModelError(nameof(request.EndedAt), "EndedAt must be within the last 5 years and no more than 1 day ahead.");
            else
                endedAt = parsed;
        }

        // SQL collation ignores case and trailing spaces, so dedupe the same way and store the trimmed name.
        var models = request.Models.Select(m => new TokenModelUsageRequest
        {
            Model = m.Model.Trim(),
            InputTokens = m.InputTokens,
            CacheWriteTokens = m.CacheWriteTokens,
            CacheReadTokens = m.CacheReadTokens,
            OutputTokens = m.OutputTokens,
        }).ToList();
        if (models.GroupBy(m => m.Model, StringComparer.OrdinalIgnoreCase).Any(g => g.Count() > 1))
            ModelState.AddModelError(nameof(request.Models), "Each model may appear only once (names are compared ignoring case and surrounding spaces).");

        if (!ModelState.IsValid) return ValidationProblem(ModelState);

        var reportDate = TaipeiTime.DateOf(endedAt!.Value);
        var stored = await repository.SaveSessionAsync(new TokenUsageSubmission(
            request.SessionId, userId, request.Project, endedAt.Value, reportDate, models));

        return stored ? NoContent() : Ok();
    }

    /// <summary>Admin only: daily rows for the filters plus totals (cost sums priced rows; NoPriceRows counts the rest).</summary>
    [HttpGet("daily")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<TokenUsageReport>> Daily([FromQuery] TokenUsageQuery query)
    {
        if (query.From > query.To)
        {
            ModelState.AddModelError(nameof(query.From), "From must not be after To.");
            return ValidationProblem(ModelState);
        }

        query.UserId = NullIfBlank(query.UserId);
        query.Project = NullIfBlank(query.Project);
        query.Model = NullIfBlank(query.Model);

        var rows = await repository.QueryDailyAsync(query);
        return new TokenUsageReport
        {
            Rows = rows,
            Totals = new TokenUsageTotals
            {
                InputTokens = rows.Sum(r => r.InputTokens),
                CacheWriteTokens = rows.Sum(r => r.CacheWriteTokens),
                CacheReadTokens = rows.Sum(r => r.CacheReadTokens),
                OutputTokens = rows.Sum(r => r.OutputTokens),
                Cost = rows.Sum(r => r.Cost ?? 0m),
                NoPriceRows = rows.Count(r => r.Cost is null),
            },
        };
    }

    /// <summary>Admin only: the distinct users, projects and models that have data, for the filter dropdowns.</summary>
    [HttpGet("filters")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<TokenUsageFilters>> Filters() => await repository.GetFiltersAsync();

    /// <summary>
    /// Admin only: the dashboard summary. The current window ends on <c>to</c> (default: today in Asia/Taipei) and starts
    /// on <c>from</c> (default: <c>to</c> minus 6 days); the previous window is the same number of days right before it.
    /// 400 when from is after to, the range is over 366 days, or a date is outside 2000-01-01..2100-12-31.
    /// </summary>
    [HttpGet("summary")]
    [Authorize(Roles = "Admin")]
    [ProducesResponseType<TokenSummary>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<TokenSummary>> Summary([FromQuery] TokenUsageQuery query)
    {
        // Range checks come before any date arithmetic, so no extreme value reaches AddDays.
        foreach (var (field, value) in new[] { (nameof(query.From), query.From), (nameof(query.To), query.To) })
        {
            if (value is { } d && (d < MinSummaryDate || d > MaxSummaryDate))
                ModelState.AddModelError(field, $"{field.ToLowerInvariant()} {d:yyyy-MM-dd} is outside {MinSummaryDate:yyyy-MM-dd}..{MaxSummaryDate:yyyy-MM-dd}.");
        }
        if (!ModelState.IsValid) return ValidationProblem(ModelState);

        var today = TaipeiTime.DateOf(clock.GetUtcNow());
        var to = query.To ?? today;
        var from = query.From ?? to.AddDays(-6);

        if (from > to)
        {
            var defaulted = query.To is null ? " (to defaulted to today, Asia/Taipei)" : "";
            ModelState.AddModelError(nameof(query.From),
                $"from {from:yyyy-MM-dd} is after to {to:yyyy-MM-dd}{defaulted}. Pass from on or before to, or omit both.");
            return ValidationProblem(ModelState);
        }

        var days = to.DayNumber - from.DayNumber + 1;
        if (days > MaxSummaryDays)
        {
            ModelState.AddModelError(nameof(query.From),
                $"Range is {days} days; maximum is {MaxSummaryDays}. Move from to {to.AddDays(-(MaxSummaryDays - 1)):yyyy-MM-dd} or later.");
            return ValidationProblem(ModelState);
        }

        // One read under the user filter only: the history rule and the latest date need rows older than both windows.
        var rows = await repository.QueryDailyAsync(new TokenUsageQuery { UserId = NullIfBlank(query.UserId) });
        return TokenSummaryBuilder.Build(rows, NullIfBlank(query.Project), NullIfBlank(query.Model), from, to, today);
    }

    private static string? NullIfBlank(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
