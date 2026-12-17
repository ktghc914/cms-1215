using CMS.API.Data;
using CMS.API.Models;
using Dapper;

namespace CMS.API.Repositories;

/// <summary>
/// dbo.TokenUsageSession (ledger, one row per SessionId + Model) and dbo.TokenUsageDaily (rollup per
/// UserId + ReportDate + Project + Model). Machine-written telemetry: no row audit (ADR 0001).
/// </summary>
public class TokenUsageRepository(IDbConnectionFactory db) : ITokenUsageRepository
{
    private sealed class StoredSession
    {
        public DateTimeOffset EndedAt { get; set; }
        public string UserId { get; set; } = "";
        public DateOnly ReportDate { get; set; }
        public string Project { get; set; } = "";
    }

    public async Task<bool> SaveSessionAsync(TokenUsageSubmission s)
    {
        using var conn = db.CreateConnection();
        conn.Open();
        using var tx = conn.BeginTransaction();

        // Serialise writers of the same session so the stale check and the replace are atomic.
        var stored = await conn.QueryFirstOrDefaultAsync<StoredSession>("""
            SELECT TOP (1) EndedAt, UserId, ReportDate, Project
            FROM dbo.TokenUsageSession WITH (UPDLOCK, HOLDLOCK)
            WHERE SessionId = @SessionId
            """, new { s.SessionId }, tx);

        if (stored is not null && s.EndedAt < stored.EndedAt)
        {
            tx.Rollback();
            return false;
        }

        await conn.ExecuteAsync("DELETE FROM dbo.TokenUsageSession WHERE SessionId = @SessionId", new { s.SessionId }, tx);
        await conn.ExecuteAsync("""
            INSERT INTO dbo.TokenUsageSession
                (SessionId, Model, UserId, Project, EndedAt, ReportDate,
                 InputTokens, CacheWriteTokens, CacheReadTokens, OutputTokens)
            VALUES
                (@SessionId, @Model, @UserId, @Project, @EndedAt, @ReportDate,
                 @InputTokens, @CacheWriteTokens, @CacheReadTokens, @OutputTokens)
            """,
            s.Models.Select(m => new
            {
                s.SessionId, m.Model, s.UserId, s.Project, s.EndedAt, s.ReportDate,
                m.InputTokens, m.CacheWriteTokens, m.CacheReadTokens, m.OutputTokens,
            }), tx);

        // Recompute the new combination and, when the session moved, the old one (which may now be empty).
        await RecomputeDailyAsync(conn, tx, s.UserId, s.ReportDate, s.Project);
        if (stored is not null
            && (stored.UserId != s.UserId || stored.ReportDate != s.ReportDate || stored.Project != s.Project))
            await RecomputeDailyAsync(conn, tx, stored.UserId, stored.ReportDate, stored.Project);

        tx.Commit();
        return true;
    }

    /// <summary>
    /// Rebuilds every daily row of one (UserId, ReportDate, Project) from the session ledger. Rows with no sessions
    /// left simply aren't re-inserted. Cost = Σ(count × rate / 1,000,000) with the ModelPrice row of the latest
    /// EffectiveFrom ≤ ReportDate for the exact model; NULL when the model has no price.
    /// </summary>
    private static Task RecomputeDailyAsync(System.Data.IDbConnection conn, System.Data.IDbTransaction tx,
        string userId, DateOnly reportDate, string project) =>
        conn.ExecuteAsync("""
            DELETE FROM dbo.TokenUsageDaily
            WHERE UserId = @userId AND ReportDate = @reportDate AND Project = @project;

            INSERT INTO dbo.TokenUsageDaily
                (UserId, ReportDate, Project, Model, InputTokens, CacheWriteTokens, CacheReadTokens, OutputTokens, Cost)
            SELECT t.UserId, t.ReportDate, t.Project, t.Model,
                   t.InputTokens, t.CacheWriteTokens, t.CacheReadTokens, t.OutputTokens,
                   CASE WHEN p.Model IS NULL THEN NULL
                        ELSE CAST((CAST(t.InputTokens AS decimal(38, 6)) * p.InputPerMTok
                                 + CAST(t.CacheWriteTokens AS decimal(38, 6)) * p.CacheWritePerMTok
                                 + CAST(t.CacheReadTokens AS decimal(38, 6)) * p.CacheReadPerMTok
                                 + CAST(t.OutputTokens AS decimal(38, 6)) * p.OutputPerMTok) / 1000000 AS decimal(18, 6))
                   END
            FROM (
                SELECT UserId, ReportDate, Project, Model,
                       SUM(InputTokens) AS InputTokens, SUM(CacheWriteTokens) AS CacheWriteTokens,
                       SUM(CacheReadTokens) AS CacheReadTokens, SUM(OutputTokens) AS OutputTokens
                FROM dbo.TokenUsageSession
                WHERE UserId = @userId AND ReportDate = @reportDate AND Project = @project
                GROUP BY UserId, ReportDate, Project, Model
            ) AS t
            OUTER APPLY (
                SELECT TOP (1) mp.Model, mp.InputPerMTok, mp.CacheWritePerMTok, mp.CacheReadPerMTok, mp.OutputPerMTok
                FROM dbo.ModelPrice mp
                WHERE mp.Model = t.Model AND mp.EffectiveFrom <= t.ReportDate
                ORDER BY mp.EffectiveFrom DESC
            ) AS p;
            """, new { userId, reportDate, project }, tx);
}
