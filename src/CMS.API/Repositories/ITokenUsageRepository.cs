using CMS.API.Models;

namespace CMS.API.Repositories;

public interface ITokenUsageRepository
{
    /// <summary>
    /// Replaces the session's rows and recomputes the affected daily rows in one transaction.
    /// Returns false (and changes nothing) when the stored EndedAt for the SessionId is newer than the submission's.
    /// </summary>
    Task<bool> SaveSessionAsync(TokenUsageSubmission submission);
}
