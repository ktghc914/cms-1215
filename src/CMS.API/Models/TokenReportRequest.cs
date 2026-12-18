using System.ComponentModel.DataAnnotations;

namespace CMS.API.Models;

/// <summary>POST /api/TokenReport body: one Claude Code session's token usage, per model.</summary>
public class TokenReportRequest
{
    public const int SessionIdMaxLength = 100;
    public const int UserIdMaxLength = 320;
    public const int ProjectMaxLength = 200;
    public const int ModelMaxLength = 100;
    public const int MaxModels = 50;
    public const long MaxTokens = 1_000_000_000_000;   // per counter; keeps daily sums well inside bigint

    [Required, StringLength(SessionIdMaxLength)] public string SessionId { get; set; } = "";

    /// <summary>Trimmed and lowercased before it is stored; must contain '@'. Length is checked after trimming.</summary>
    [Required] public string UserId { get; set; } = "";

    [Required, StringLength(ProjectMaxLength)] public string Project { get; set; } = "";

    /// <summary>ISO 8601 with an offset (e.g. 2026-12-16T23:41:05+08:00). Kept as text so a missing offset can be rejected.</summary>
    [Required] public string EndedAt { get; set; } = "";

    [Required, MinLength(1), MaxLength(MaxModels)] public List<TokenModelUsageRequest> Models { get; set; } = [];
}

public class TokenModelUsageRequest
{
    [Required, StringLength(TokenReportRequest.ModelMaxLength)] public string Model { get; set; } = "";
    [Range(0, TokenReportRequest.MaxTokens)] public long InputTokens { get; set; }
    [Range(0, TokenReportRequest.MaxTokens)] public long CacheWriteTokens { get; set; }
    [Range(0, TokenReportRequest.MaxTokens)] public long CacheReadTokens { get; set; }
    [Range(0, TokenReportRequest.MaxTokens)] public long OutputTokens { get; set; }
}

/// <summary>A validated, normalized report handed to the repository. ReportDate is the Asia/Taipei date of EndedAt.</summary>
public record TokenUsageSubmission(
    string SessionId,
    string UserId,
    string Project,
    DateTimeOffset EndedAt,
    DateOnly ReportDate,
    IReadOnlyList<TokenModelUsageRequest> Models);

/// <summary>GET /api/TokenReport/daily query string. All filters optional; From / To are inclusive.</summary>
public class TokenUsageQuery
{
    public DateOnly? From { get; set; }
    public DateOnly? To { get; set; }
    public string? UserId { get; set; }
    public string? Project { get; set; }
    public string? Model { get; set; }
}

/// <summary>One dbo.TokenUsageDaily row. Cost is null when the model had no price on that date.</summary>
public class TokenUsageDailyRow
{
    public DateOnly ReportDate { get; set; }
    public string UserId { get; set; } = "";
    public string Project { get; set; } = "";
    public string Model { get; set; } = "";
    public long InputTokens { get; set; }
    public long CacheWriteTokens { get; set; }
    public long CacheReadTokens { get; set; }
    public long OutputTokens { get; set; }
    public decimal? Cost { get; set; }
}

/// <summary>Sums over the filtered rows. Cost sums priced rows only; NoPriceRows counts the rest.</summary>
public class TokenUsageTotals
{
    public long InputTokens { get; set; }
    public long CacheWriteTokens { get; set; }
    public long CacheReadTokens { get; set; }
    public long OutputTokens { get; set; }
    public decimal Cost { get; set; }
    public int NoPriceRows { get; set; }
}

public class TokenUsageReport
{
    public List<TokenUsageDailyRow> Rows { get; set; } = [];
    public TokenUsageTotals Totals { get; set; } = new();
}

/// <summary>Distinct values present in the daily table, to fill the report's dropdowns.</summary>
public class TokenUsageFilters
{
    public List<string> UserIds { get; set; } = [];
    public List<string> Projects { get; set; } = [];
    public List<string> Models { get; set; } = [];
}
