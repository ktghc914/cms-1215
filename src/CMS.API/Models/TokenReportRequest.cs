using System.ComponentModel.DataAnnotations;

namespace CMS.API.Models;

/// <summary>POST /api/TokenReport body: one Claude Code session's token usage, per model.</summary>
public class TokenReportRequest
{
    public const int SessionIdMaxLength = 100;
    public const int UserIdMaxLength = 320;
    public const int ProjectMaxLength = 200;
    public const int ModelMaxLength = 100;

    [Required, StringLength(SessionIdMaxLength)] public string SessionId { get; set; } = "";

    /// <summary>Trimmed and lowercased before it is stored; must contain '@'. Length is checked after trimming.</summary>
    [Required] public string UserId { get; set; } = "";

    [Required, StringLength(ProjectMaxLength)] public string Project { get; set; } = "";

    /// <summary>ISO 8601 with an offset (e.g. 2026-12-16T23:41:05+08:00). Kept as text so a missing offset can be rejected.</summary>
    [Required] public string EndedAt { get; set; } = "";

    [Required, MinLength(1)] public List<TokenModelUsageRequest> Models { get; set; } = [];
}

public class TokenModelUsageRequest
{
    [Required, StringLength(TokenReportRequest.ModelMaxLength)] public string Model { get; set; } = "";
    [Range(0, long.MaxValue)] public long InputTokens { get; set; }
    [Range(0, long.MaxValue)] public long CacheWriteTokens { get; set; }
    [Range(0, long.MaxValue)] public long CacheReadTokens { get; set; }
    [Range(0, long.MaxValue)] public long OutputTokens { get; set; }
}

/// <summary>A validated, normalized report handed to the repository. ReportDate is the Asia/Taipei date of EndedAt.</summary>
public record TokenUsageSubmission(
    string SessionId,
    string UserId,
    string Project,
    DateTimeOffset EndedAt,
    DateOnly ReportDate,
    IReadOnlyList<TokenModelUsageRequest> Models);
