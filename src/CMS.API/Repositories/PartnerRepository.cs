using System.Data;
using System.Text;
using CMS.API.Auditing;
using CMS.API.Data;
using CMS.API.Models;
using Dapper;

namespace CMS.API.Repositories;

public class PartnerRepository(IDbConnectionFactory db, IRowAuditWriter audit) : IPartnerRepository
{
    private const string TableName = "Partner";

    private const string SelectColumns = """
        SELECT p.pkid AS Pkid, p.Name, p.AppKey, p.NameOnPartnerMenu, p.NameOnCourseDetailPage,
               p.DisplayOrder, p.ImageFilename,
               (SELECT COUNT(*) FROM dbo.Course c WHERE c.Partner_pkid = p.pkid) AS CourseCount,
               (SELECT COUNT(*) FROM dbo.Certification ce WHERE ce.Partner_pkid = p.pkid) AS CertificationCount,
               (SELECT COUNT(*) FROM dbo.PartnerCourseGroup g WHERE g.Partner_pkid = p.pkid) AS PartnerCourseGroupCount,
               (SELECT COUNT(*) FROM dbo.Promotion2 pr WHERE pr.RelatedPartner_pkid = p.pkid) AS Promotion2Count
        FROM dbo.Partner p
        """;

    private const string OrderBy = " ORDER BY p.DisplayOrder, p.pkid";

    public async Task<IEnumerable<Partner>> GetAllAsync()
    {
        using var conn = db.CreateConnection();
        return await conn.QueryAsync<Partner>(SelectColumns + OrderBy);
    }

    public async Task<IEnumerable<Partner>> QueryAsync(PartnerQuery query)
    {
        var sql = new StringBuilder(SelectColumns).Append(" WHERE 1 = 1");
        var p = new DynamicParameters();

        if (!string.IsNullOrWhiteSpace(query.Keyword))
        {
            sql.Append("""
                 AND (p.Name LIKE @Keyword OR p.AppKey LIKE @Keyword OR p.NameOnPartnerMenu LIKE @Keyword
                      OR p.NameOnCourseDetailPage LIKE @Keyword OR p.ImageFilename LIKE @Keyword)
                """);
            p.Add("Keyword", $"%{EscapeLike(query.Keyword.Trim())}%");
        }
        sql.Append(OrderBy);

        using var conn = db.CreateConnection();
        return await conn.QueryAsync<Partner>(sql.ToString(), p);
    }

    public async Task<Partner?> GetByIdAsync(short pkid)
    {
        using var conn = db.CreateConnection();
        return await conn.QuerySingleOrDefaultAsync<Partner>(
            $"{SelectColumns} WHERE p.pkid = @pkid", new { pkid });
    }

    public async Task<Partner> CreateAsync(PartnerRequest request)
    {
        using var conn = db.CreateConnection();
        conn.Open();
        using var tx = conn.BeginTransaction();

        var pkid = await conn.ExecuteScalarAsync<short>("""
            INSERT INTO dbo.Partner (Name, AppKey, NameOnPartnerMenu, NameOnCourseDetailPage, DisplayOrder, ImageFilename)
            VALUES (@Name, @AppKey, @NameOnPartnerMenu, @NameOnCourseDetailPage, @DisplayOrder, @ImageFilename);
            SELECT CAST(SCOPE_IDENTITY() AS smallint);
            """, request, tx);
        var created = await conn.QuerySingleAsync<Partner>($"{SelectColumns} WHERE p.pkid = @pkid", new { pkid }, tx);
        await audit.LogInsertAsync(TableName, created, tx);

        tx.Commit();
        return created;
    }

    public async Task<bool> UpdateAsync(PartnerRequest request)
    {
        using var conn = db.CreateConnection();
        conn.Open();
        using var tx = conn.BeginTransaction();

        var before = await SnapshotAsync(conn, tx, request.Pkid ?? 0);
        if (before is null) return false;

        await conn.ExecuteAsync("""
            UPDATE dbo.Partner
            SET Name = @Name, AppKey = @AppKey, NameOnPartnerMenu = @NameOnPartnerMenu,
                NameOnCourseDetailPage = @NameOnCourseDetailPage, DisplayOrder = @DisplayOrder,
                ImageFilename = @ImageFilename
            WHERE pkid = @Pkid
            """, request, tx);
        var after = (await SnapshotAsync(conn, tx, request.Pkid ?? 0))!;
        await audit.LogUpdateAsync(TableName, before, after, tx);

        tx.Commit();
        return true;
    }

    public async Task<bool> DeleteAsync(short pkid)
    {
        using var conn = db.CreateConnection();
        conn.Open();
        using var tx = conn.BeginTransaction();

        var row = await SnapshotAsync(conn, tx, pkid);
        if (row is null) return false;

        await conn.ExecuteAsync("DELETE FROM dbo.Partner WHERE pkid = @pkid", new { pkid }, tx);
        await audit.LogDeleteAsync(TableName, row, tx);

        tx.Commit();
        return true;
    }

    /// <summary>Audit snapshot: the table's own columns only (counts stay 0 on both sides), row-locked.</summary>
    private static Task<Partner?> SnapshotAsync(IDbConnection conn, IDbTransaction tx, short pkid) =>
        conn.QuerySingleOrDefaultAsync<Partner>("""
            SELECT pkid AS Pkid, Name, AppKey, NameOnPartnerMenu, NameOnCourseDetailPage, DisplayOrder, ImageFilename
            FROM dbo.Partner WITH (UPDLOCK, HOLDLOCK) WHERE pkid = @pkid
            """, new { pkid }, tx);

    private static string EscapeLike(string value) =>
        value.Replace("[", "[[]").Replace("%", "[%]").Replace("_", "[_]");
}
