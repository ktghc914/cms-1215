using System.Data;
using System.Text;
using CMS.API.Auditing;
using CMS.API.Data;
using CMS.API.Models;
using Dapper;

namespace CMS.API.Repositories;

public class PublishStatusRepository(IDbConnectionFactory db, IRowAuditWriter audit) : IPublishStatusRepository
{
    private const string TableName = "PublishStatus";

    private const string SelectColumns = """
        SELECT s.pkid AS Pkid, s.Description, s.IsDraft, s.IsPublished, s.IsDiscontinued,
               (SELECT COUNT(*) FROM dbo.Course c WHERE c.PublishStatus_pkid = s.pkid) AS CourseCount,
               (SELECT COUNT(*) FROM dbo.Promotion2 p WHERE p.PublishStatus_pkid = s.pkid) AS Promotion2Count
        FROM dbo.PublishStatus s
        """;

    public async Task<IEnumerable<PublishStatus>> GetAllAsync()
    {
        using var conn = db.CreateConnection();
        return await conn.QueryAsync<PublishStatus>($"{SelectColumns} ORDER BY s.pkid");
    }

    public async Task<IEnumerable<PublishStatus>> QueryAsync(PublishStatusQuery query)
    {
        var sql = new StringBuilder(SelectColumns).Append(" WHERE 1 = 1");
        var p = new DynamicParameters();

        if (!string.IsNullOrWhiteSpace(query.Keyword))
        {
            sql.Append(" AND s.Description LIKE @Keyword");
            p.Add("Keyword", $"%{EscapeLike(query.Keyword.Trim())}%");
        }
        if (query.IsDraft.HasValue)
        {
            sql.Append(" AND s.IsDraft = @IsDraft");
            p.Add("IsDraft", query.IsDraft);
        }
        if (query.IsPublished.HasValue)
        {
            sql.Append(" AND s.IsPublished = @IsPublished");
            p.Add("IsPublished", query.IsPublished);
        }
        if (query.IsDiscontinued.HasValue)
        {
            sql.Append(" AND s.IsDiscontinued = @IsDiscontinued");
            p.Add("IsDiscontinued", query.IsDiscontinued);
        }
        sql.Append(" ORDER BY s.pkid");

        using var conn = db.CreateConnection();
        return await conn.QueryAsync<PublishStatus>(sql.ToString(), p);
    }

    public async Task<PublishStatus?> GetByIdAsync(byte pkid)
    {
        using var conn = db.CreateConnection();
        return await conn.QuerySingleOrDefaultAsync<PublishStatus>(
            $"{SelectColumns} WHERE s.pkid = @pkid", new { pkid });
    }

    public async Task<bool> ExistsAsync(byte pkid)
    {
        using var conn = db.CreateConnection();
        return await conn.ExecuteScalarAsync<int>(
            "SELECT COUNT(*) FROM dbo.PublishStatus WHERE pkid = @pkid", new { pkid }) > 0;
    }

    public async Task<PublishStatus> CreateAsync(PublishStatusRequest request)
    {
        using var conn = db.CreateConnection();
        conn.Open();
        using var tx = conn.BeginTransaction();

        // pkid is not IDENTITY: it is supplied by the caller.
        await conn.ExecuteAsync("""
            INSERT INTO dbo.PublishStatus (pkid, Description, IsDraft, IsPublished, IsDiscontinued)
            VALUES (@Pkid, @Description, @IsDraft, @IsPublished, @IsDiscontinued)
            """, request, tx);
        var created = await conn.QuerySingleAsync<PublishStatus>(
            $"{SelectColumns} WHERE s.pkid = @Pkid", new { request.Pkid }, tx);
        await audit.LogInsertAsync(TableName, created, tx);

        tx.Commit();
        return created;
    }

    public async Task<bool> UpdateAsync(PublishStatusRequest request)
    {
        using var conn = db.CreateConnection();
        conn.Open();
        using var tx = conn.BeginTransaction();

        var before = await SnapshotAsync(conn, tx, request.Pkid);
        if (before is null) return false;

        await conn.ExecuteAsync("""
            UPDATE dbo.PublishStatus
            SET Description = @Description, IsDraft = @IsDraft,
                IsPublished = @IsPublished, IsDiscontinued = @IsDiscontinued
            WHERE pkid = @Pkid
            """, request, tx);
        var after = (await SnapshotAsync(conn, tx, request.Pkid))!;
        await audit.LogUpdateAsync(TableName, before, after, tx);

        tx.Commit();
        return true;
    }

    public async Task<bool> DeleteAsync(byte pkid)
    {
        using var conn = db.CreateConnection();
        conn.Open();
        using var tx = conn.BeginTransaction();

        var row = await SnapshotAsync(conn, tx, pkid);
        if (row is null) return false;

        await conn.ExecuteAsync("DELETE FROM dbo.PublishStatus WHERE pkid = @pkid", new { pkid }, tx);
        await audit.LogDeleteAsync(TableName, row, tx);

        tx.Commit();
        return true;
    }

    /// <summary>Audit snapshot: the table's own columns only (counts stay 0 on both sides), row-locked.</summary>
    private static Task<PublishStatus?> SnapshotAsync(IDbConnection conn, IDbTransaction tx, byte pkid) =>
        conn.QuerySingleOrDefaultAsync<PublishStatus>("""
            SELECT pkid AS Pkid, Description, IsDraft, IsPublished, IsDiscontinued
            FROM dbo.PublishStatus WITH (UPDLOCK, HOLDLOCK) WHERE pkid = @pkid
            """, new { pkid }, tx);

    private static string EscapeLike(string value) =>
        value.Replace("[", "[[]").Replace("%", "[%]").Replace("_", "[_]");
}
