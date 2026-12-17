using CMS.API.Models;

namespace CMS.API.Repositories;

public interface ITokenUsageRepository
{
    /// <summary>
    /// Replaces the session's rows and recomputes the affected daily rows in one transaction.
    /// Returns false (and changes nothing) when the stored EndedAt for the SessionId is newer than the submission's.
    /// </summary>
    Task<bool> SaveSessionAsync(TokenUsageSubmission submission);

    /// <summary>Daily rows matching the filters (null = no filter, dates inclusive), oldest date first.</summary>
    Task<List<TokenUsageDailyRow>> QueryDailyAsync(TokenUsageQuery query);

    /// <summary>Distinct UserIds, Projects and Models in dbo.TokenUsageDaily, sorted.</summary>
    Task<TokenUsageFilters> GetFiltersAsync();
}
