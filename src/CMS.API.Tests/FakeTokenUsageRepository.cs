using CMS.API.Models;
using CMS.API.Repositories;

namespace CMS.API.Tests;

/// <summary>
/// In-memory ITokenUsageRepository: keeps the accepted submissions (latest per SessionId) and applies the same
/// stale rule as the SQL one (older EndedAt than the stored one is ignored). The SQL itself is verified manually.
/// </summary>
public class FakeTokenUsageRepository : ITokenUsageRepository
{
    private readonly Dictionary<string, TokenUsageSubmission> _sessions = new(StringComparer.Ordinal);

    public int SaveCalls { get; private set; }

    public IReadOnlyCollection<TokenUsageSubmission> Sessions
    {
        get { lock (_sessions) return _sessions.Values.ToList(); }
    }

    public Task<bool> SaveSessionAsync(TokenUsageSubmission submission)
    {
        lock (_sessions)
        {
            SaveCalls++;
            if (_sessions.TryGetValue(submission.SessionId, out var stored) && submission.EndedAt < stored.EndedAt)
                return Task.FromResult(false);
            _sessions[submission.SessionId] = submission;
            return Task.FromResult(true);
        }
    }

    /// <summary>Daily rows the report endpoints read; tests seed it directly.</summary>
    public List<TokenUsageDailyRow> Daily { get; } = [];

    public Task<List<TokenUsageDailyRow>> QueryDailyAsync(TokenUsageQuery q) =>
        Task.FromResult(Daily
            .Where(r => (q.From is null || r.ReportDate >= q.From) && (q.To is null || r.ReportDate <= q.To)
                        && Matches(r.UserId, q.UserId) && Matches(r.Project, q.Project) && Matches(r.Model, q.Model))
            .OrderBy(r => r.ReportDate).ThenBy(r => r.UserId).ThenBy(r => r.Project).ThenBy(r => r.Model)
            .ToList());

    // Like the SQL collation: ignore case and trailing spaces.
    private static bool Matches(string value, string? filter) =>
        filter is null || string.Equals(value.TrimEnd(), filter.TrimEnd(), StringComparison.OrdinalIgnoreCase);

    public Task<TokenUsageFilters> GetFiltersAsync() => Task.FromResult(new TokenUsageFilters
    {
        UserIds = Daily.Select(r => r.UserId).Distinct().Order(StringComparer.Ordinal).ToList(),
        Projects = Daily.Select(r => r.Project).Distinct().Order(StringComparer.Ordinal).ToList(),
        Models = Daily.Select(r => r.Model).Distinct().Order(StringComparer.Ordinal).ToList(),
    });
}
