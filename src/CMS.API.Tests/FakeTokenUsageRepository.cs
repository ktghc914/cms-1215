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
}
