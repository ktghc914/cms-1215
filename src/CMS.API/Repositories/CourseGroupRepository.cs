using System.Text;
using CMS.API.Data;
using CMS.API.Models;
using Dapper;

namespace CMS.API.Repositories;

public class CourseGroupRepository(IDbConnectionFactory db) : ICourseGroupRepository
{
    private const string SelectColumns = """
        SELECT g.pkid AS Pkid, g.Description,
               (SELECT COUNT(*) FROM dbo.Course c WHERE c.CourseGroup_pkid = g.pkid) AS CourseCount,
               (SELECT COUNT(*) FROM dbo.PartnerCourseGroup pg WHERE pg.CourseGroup_pkid = g.pkid) AS PartnerCourseGroupCount
        FROM dbo.CourseGroup g
        """;

    private const string OrderBy = " ORDER BY g.pkid DESC";

    public async Task<IEnumerable<CourseGroup>> GetAllAsync()
    {
        using var conn = db.CreateConnection();
        return await conn.QueryAsync<CourseGroup>(SelectColumns + OrderBy);
    }

    public async Task<IEnumerable<CourseGroup>> QueryAsync(CourseGroupQuery query)
    {
        var sql = new StringBuilder(SelectColumns).Append(" WHERE 1 = 1");
        var p = new DynamicParameters();

        if (!string.IsNullOrWhiteSpace(query.Keyword))
        {
            sql.Append(" AND g.Description LIKE @Keyword");
            p.Add("Keyword", $"%{EscapeLike(query.Keyword.Trim())}%");
        }
        sql.Append(OrderBy);

        using var conn = db.CreateConnection();
        return await conn.QueryAsync<CourseGroup>(sql.ToString(), p);
    }

    public async Task<CourseGroup?> GetByIdAsync(short pkid)
    {
        using var conn = db.CreateConnection();
        return await conn.QuerySingleOrDefaultAsync<CourseGroup>(
            $"{SelectColumns} WHERE g.pkid = @pkid", new { pkid });
    }

    public async Task<CourseGroup> CreateAsync(CourseGroupRequest request)
    {
        using var conn = db.CreateConnection();
        var pkid = await conn.ExecuteScalarAsync<short>("""
            INSERT INTO dbo.CourseGroup (Description) VALUES (@Description);
            SELECT CAST(SCOPE_IDENTITY() AS smallint);
            """, request);
        return await conn.QuerySingleAsync<CourseGroup>($"{SelectColumns} WHERE g.pkid = @pkid", new { pkid });
    }

    public async Task<bool> UpdateAsync(CourseGroupRequest request)
    {
        using var conn = db.CreateConnection();
        var rows = await conn.ExecuteAsync(
            "UPDATE dbo.CourseGroup SET Description = @Description WHERE pkid = @Pkid", request);
        return rows > 0;
    }

    public async Task<bool> DeleteAsync(short pkid)
    {
        using var conn = db.CreateConnection();
        return await conn.ExecuteAsync("DELETE FROM dbo.CourseGroup WHERE pkid = @pkid", new { pkid }) > 0;
    }

    private static string EscapeLike(string value) =>
        value.Replace("[", "[[]").Replace("%", "[%]").Replace("_", "[_]");
}
