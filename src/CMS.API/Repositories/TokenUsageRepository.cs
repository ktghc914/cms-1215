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

        // Concurrent sessions of the same (UserId, ReportDate, Project) would otherwise race in the daily
        // delete + insert (deadlock / duplicate PK). Take transaction-owned app locks, in a fixed order so two
        // sessions that touch both combinations cannot deadlock on the locks themselves.
        var previous = await conn.QueryFirstOrDefaultAsync<StoredSession>("""
            SELECT TOP (1) EndedAt, UserId, ReportDate, Project
            FROM dbo.TokenUsageSession
            WHERE SessionId = @SessionId
            """, new { s.SessionId }, tx);
        var lockKeys = new List<string> { DailyLockKey(s.UserId, s.ReportDate, s.Project) };
        if (previous is not null) lockKeys.Add(DailyLockKey(previous.UserId, previous.ReportDate, previous.Project));
        foreach (var key in lockKeys.Distinct(StringComparer.Ordinal).Order(StringComparer.Ordinal))
            await AcquireLockAsync(conn, tx, key);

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

    private static string DailyLockKey(string userId, DateOnly reportDate, string project) =>
        $"TokenUsageDaily|{userId}|{reportDate:yyyy-MM-dd}|{project}".ToLowerInvariant();

    private static async Task AcquireLockAsync(System.Data.IDbConnection conn, System.Data.IDbTransaction tx, string key)
    {
        // @Resource is limited to 255 chars; hash the key so long project names fit.
        var resource = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(key)));
        var result = await conn.ExecuteScalarAsync<int>("""
            DECLARE @r int;
            EXEC @r = sp_getapplock @Resource = @resource, @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 30000;
            SELECT @r;
            """, new { resource }, tx);
        if (result < 0) throw new InvalidOperationException($"Could not take the token usage lock (sp_getapplock returned {result}).");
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

    public async Task<List<TokenUsageDailyRow>> QueryDailyAsync(TokenUsageQuery q)
    {
        using var conn = db.CreateConnection();
        var rows = await conn.QueryAsync<TokenUsageDailyRow>("""
            SELECT ReportDate, UserId, Project, Model,
                   InputTokens, CacheWriteTokens, CacheReadTokens, OutputTokens, Cost
            FROM dbo.TokenUsageDaily
            WHERE (@From IS NULL OR ReportDate >= @From)
              AND (@To IS NULL OR ReportDate <= @To)
              AND (@UserId IS NULL OR UserId = @UserId)
              AND (@Project IS NULL OR Project = @Project)
              AND (@Model IS NULL OR Model = @Model)
            ORDER BY ReportDate, UserId, Project, Model
            """, new { q.From, q.To, q.UserId, q.Project, q.Model });
        return rows.ToList();
    }

    public async Task<TokenUsageFilters> GetFiltersAsync()
    {
        using var conn = db.CreateConnection();
        using var multi = await conn.QueryMultipleAsync("""
            SELECT DISTINCT UserId FROM dbo.TokenUsageDaily ORDER BY UserId;
            SELECT DISTINCT Project FROM dbo.TokenUsageDaily ORDER BY Project;
            SELECT DISTINCT Model FROM dbo.TokenUsageDaily ORDER BY Model;
            """);
        return new TokenUsageFilters
        {
            UserIds = (await multi.ReadAsync<string>()).ToList(),
            Projects = (await multi.ReadAsync<string>()).ToList(),
            Models = (await multi.ReadAsync<string>()).ToList(),
        };
    }
}
