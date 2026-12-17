using System.Data;
using System.Text;
using CMS.API.Auditing;
using CMS.API.Data;
using CMS.API.Models;
using Dapper;

namespace CMS.API.Repositories;

public class CourseRepository(IDbConnectionFactory db, IRowAuditWriter audit) : ICourseRepository
{
    private const string TableName = "Course";

    /// <summary>List columns + child counts; the {0} slot takes the extra get-by-id columns.</summary>
    private const string SelectTemplate = """
        SELECT c.pkid AS Pkid, c.DisplayOrder, c.CourseId, c.ProdCourseId, c.Title,
               c.Partner_pkid AS PartnerPkid, c.CourseGroup_pkid AS CourseGroupPkid,
               c.PublishStatus_pkid AS PublishStatusPkid,
               c.ScheduleOn, c.ScheduleOff, c.Hour, c.ListPrice, c.LearningCredit, c.CanRepeat,
               (SELECT COUNT(*) FROM dbo.CourseFAQ f WHERE f.Course_pkid = c.pkid) AS FaqCount,
               (SELECT COUNT(*) FROM dbo.CourseRelatedLink l WHERE l.Course_pkid = c.pkid) AS RelatedLinkCount,
               (SELECT COUNT(*) FROM dbo.HotCourse h WHERE h.Course_pkid = c.pkid) AS HotCourseCount{0},
               p.pkid AS Pkid, p.Name,
               g.pkid AS Pkid, g.Description,
               s.pkid AS Pkid, s.Description
        FROM dbo.Course c
        JOIN dbo.Partner p ON p.pkid = c.Partner_pkid
        LEFT JOIN dbo.CourseGroup g ON g.pkid = c.CourseGroup_pkid
        JOIN dbo.PublishStatus s ON s.pkid = c.PublishStatus_pkid
        """;

    private static readonly string ListSelect = string.Format(SelectTemplate, "");

    private static readonly string DetailSelect = string.Format(SelectTemplate, """
        ,
               c.OfficialTitle, c.FriendlyUrl, c.Material, c.Objective, c.Target, c.Prerequisites,
               c.Outline, c.TowardCertOrExam, c.Note, c.OtherInfo
        """);

    private const string OrderBy = " ORDER BY c.DisplayOrder, c.pkid DESC";
    private const string SplitOn = "Pkid,Pkid,Pkid";

    private const string WritableColumns = """
        Title = @Title, OfficialTitle = @OfficialTitle, CourseId = @CourseId, ProdCourseId = @ProdCourseId,
        FriendlyUrl = @FriendlyUrl, DisplayOrder = @DisplayOrder, Partner_pkid = @PartnerPkid,
        CourseGroup_pkid = @CourseGroupPkid, PublishStatus_pkid = @PublishStatusPkid,
        ScheduleOn = @ScheduleOn, ScheduleOff = @ScheduleOff, Hour = @Hour, ListPrice = @ListPrice,
        LearningCredit = @LearningCredit, Material = @Material, Objective = @Objective, Target = @Target,
        Prerequisites = @Prerequisites, Outline = @Outline, TowardCertOrExam = @TowardCertOrExam,
        Note = @Note, OtherInfo = @OtherInfo, CanRepeat = @CanRepeat
        """;

    public async Task<IEnumerable<Course>> GetAllAsync()
    {
        using var conn = db.CreateConnection();
        return await QueryCoursesAsync(conn, null, ListSelect + OrderBy, null);
    }

    public async Task<IEnumerable<Course>> QueryAsync(CourseQuery query)
    {
        var sql = new StringBuilder(ListSelect).Append(" WHERE 1 = 1");
        var p = new DynamicParameters();

        if (!string.IsNullOrWhiteSpace(query.Keyword))
        {
            sql.Append("""
                 AND (c.Title LIKE @Keyword OR c.OfficialTitle LIKE @Keyword OR c.CourseId LIKE @Keyword
                      OR c.ProdCourseId LIKE @Keyword OR c.FriendlyUrl LIKE @Keyword)
                """);
            p.Add("Keyword", $"%{EscapeLike(query.Keyword.Trim())}%");
        }
        if (query.PartnerPkid.HasValue)
        {
            sql.Append(" AND c.Partner_pkid = @PartnerPkid");
            p.Add("PartnerPkid", query.PartnerPkid);
        }
        if (query.CourseGroupPkid.HasValue)
        {
            sql.Append(" AND c.CourseGroup_pkid = @CourseGroupPkid");
            p.Add("CourseGroupPkid", query.CourseGroupPkid);
        }
        if (query.PublishStatusPkid.HasValue)
        {
            sql.Append(" AND c.PublishStatus_pkid = @PublishStatusPkid");
            p.Add("PublishStatusPkid", query.PublishStatusPkid);
        }
        if (query.CertificationPkid.HasValue)
        {
            sql.Append(" AND EXISTS (SELECT 1 FROM dbo.CourseInCertification ci WHERE ci.Course_pkid = c.pkid AND ci.Certification_pkid = @CertificationPkid)");
            p.Add("CertificationPkid", query.CertificationPkid);
        }
        if (query.JobCategoryPkid.HasValue)
        {
            sql.Append(" AND EXISTS (SELECT 1 FROM dbo.CourseJobCategories cj WHERE cj.Course_pkid = c.pkid AND cj.JobCategory_pkid = @JobCategoryPkid)");
            p.Add("JobCategoryPkid", query.JobCategoryPkid);
        }
        if (query.CanRepeat.HasValue)
        {
            sql.Append(" AND c.CanRepeat = @CanRepeat");
            p.Add("CanRepeat", query.CanRepeat);
        }
        AddDate(sql, p, "c.ScheduleOn >= @ScheduleOnFrom", "ScheduleOnFrom", query.ScheduleOnFrom);
        AddDate(sql, p, "c.ScheduleOn <= @ScheduleOnTo", "ScheduleOnTo", query.ScheduleOnTo);
        AddDate(sql, p, "c.ScheduleOff >= @ScheduleOffFrom", "ScheduleOffFrom", query.ScheduleOffFrom);
        AddDate(sql, p, "c.ScheduleOff <= @ScheduleOffTo", "ScheduleOffTo", query.ScheduleOffTo);
        sql.Append(OrderBy);

        using var conn = db.CreateConnection();
        return await QueryCoursesAsync(conn, null, sql.ToString(), p);
    }

    public async Task<Course?> GetByIdAsync(int pkid)
    {
        using var conn = db.CreateConnection();
        conn.Open();
        return await GetByIdAsync(conn, null, pkid);
    }

    public async Task<Course> CreateAsync(CourseRequest request)
    {
        using var conn = db.CreateConnection();
        conn.Open();
        using var tx = conn.BeginTransaction();

        var pkid = await conn.ExecuteScalarAsync<int>("""
            INSERT INTO dbo.Course (Title, OfficialTitle, CourseId, ProdCourseId, FriendlyUrl, DisplayOrder,
                Partner_pkid, CourseGroup_pkid, PublishStatus_pkid, ScheduleOn, ScheduleOff, Hour, ListPrice,
                LearningCredit, Material, Objective, Target, Prerequisites, Outline, TowardCertOrExam, Note,
                OtherInfo, CanRepeat)
            VALUES (@Title, @OfficialTitle, @CourseId, @ProdCourseId, @FriendlyUrl, @DisplayOrder,
                @PartnerPkid, @CourseGroupPkid, @PublishStatusPkid, @ScheduleOn, @ScheduleOff, @Hour, @ListPrice,
                @LearningCredit, @Material, @Objective, @Target, @Prerequisites, @Outline, @TowardCertOrExam, @Note,
                @OtherInfo, @CanRepeat);
            SELECT CAST(SCOPE_IDENTITY() AS int);
            """, request, tx);
        await ReplaceLinksAsync(conn, tx, pkid, request);

        var created = (await GetByIdAsync(conn, tx, pkid))!;
        await audit.LogInsertAsync(TableName, created, tx);

        tx.Commit();
        return created;
    }

    public async Task<bool> UpdateAsync(CourseRequest request)
    {
        using var conn = db.CreateConnection();
        conn.Open();
        using var tx = conn.BeginTransaction();

        var before = await SnapshotAsync(conn, tx, request.Pkid ?? 0);
        if (before is null) return false;

        await conn.ExecuteAsync(
            $"UPDATE dbo.Course SET {WritableColumns} WHERE pkid = @Pkid", request, tx);
        await ReplaceLinksAsync(conn, tx, request.Pkid ?? 0, request);

        var after = (await SnapshotAsync(conn, tx, request.Pkid ?? 0))!;
        await audit.LogUpdateAsync(TableName, before, after, tx);

        tx.Commit();
        return true;
    }

    /// <summary>Removes the n-n junction rows and the course in one transaction (child-count check is the controller's).</summary>
    public async Task<bool> DeleteAsync(int pkid)
    {
        using var conn = db.CreateConnection();
        conn.Open();
        using var tx = conn.BeginTransaction();

        var row = await SnapshotAsync(conn, tx, pkid);
        if (row is null) return false;

        await conn.ExecuteAsync("DELETE FROM dbo.CourseInCertification WHERE Course_pkid = @pkid", new { pkid }, tx);
        await conn.ExecuteAsync("DELETE FROM dbo.CourseJobCategories WHERE Course_pkid = @pkid", new { pkid }, tx);
        await conn.ExecuteAsync("DELETE FROM dbo.Course WHERE pkid = @pkid", new { pkid }, tx);
        await audit.LogDeleteAsync(TableName, row, tx);

        tx.Commit();
        return true;
    }

    /// <summary>
    /// Audit snapshot: the Course row's own columns only, row-locked. Counts, nav objects and n-n lists are
    /// left empty, so an Update audit lists only changed Course columns.
    /// </summary>
    private static Task<Course?> SnapshotAsync(IDbConnection conn, IDbTransaction tx, int pkid) =>
        conn.QuerySingleOrDefaultAsync<Course>("""
            SELECT pkid AS Pkid, DisplayOrder, CourseId, ProdCourseId, Title,
                   Partner_pkid AS PartnerPkid, CourseGroup_pkid AS CourseGroupPkid,
                   PublishStatus_pkid AS PublishStatusPkid,
                   ScheduleOn, ScheduleOff, Hour, ListPrice, LearningCredit, CanRepeat,
                   OfficialTitle, FriendlyUrl, Material, Objective, Target, Prerequisites,
                   Outline, TowardCertOrExam, Note, OtherInfo
            FROM dbo.Course WITH (UPDLOCK, HOLDLOCK) WHERE pkid = @pkid
            """, new { pkid }, tx);

    private static async Task<Course?> GetByIdAsync(IDbConnection conn, IDbTransaction? tx, int pkid)
    {
        var course = (await QueryCoursesAsync(conn, tx, $"{DetailSelect} WHERE c.pkid = @pkid", new { pkid }))
            .SingleOrDefault();
        if (course is null) return null;

        // n-n reads: separate queries on the same connection
        course.Certifications = (await conn.QueryAsync<CertificationLookup>("""
            SELECT ce.pkid AS Pkid, ISNULL(RTRIM(ce.Title), '') AS Title
            FROM dbo.CourseInCertification ci
            JOIN dbo.Certification ce ON ce.pkid = ci.Certification_pkid
            WHERE ci.Course_pkid = @pkid
            ORDER BY Title, ce.pkid
            """, new { pkid }, tx)).ToList();
        course.JobCategories = (await conn.QueryAsync<JobCategoryLookup>("""
            SELECT j.pkid AS Pkid, j.Description
            FROM dbo.CourseJobCategories cj
            JOIN dbo.JobCategory j ON j.pkid = cj.JobCategory_pkid
            WHERE cj.Course_pkid = @pkid
            ORDER BY j.Description, j.pkid
            """, new { pkid }, tx)).ToList();
        return course;
    }

    /// <summary>Multi-maps the FK nav objects (a NULL CourseGroup maps to null).</summary>
    private static Task<IEnumerable<Course>> QueryCoursesAsync(IDbConnection conn, IDbTransaction? tx, string sql, object? param) =>
        conn.QueryAsync<Course, PartnerLookup, CourseGroupLookup?, PublishStatusLookup, Course>(sql,
            (course, partner, group, status) =>
            {
                course.Partner = partner;
                course.CourseGroup = group;
                course.PublishStatus = status;
                return course;
            },
            param, tx, splitOn: SplitOn);

    // n-n write: delete-then-reinsert (caller owns the transaction)
    private static async Task ReplaceLinksAsync(IDbConnection conn, IDbTransaction tx, int coursePkid, CourseRequest request)
    {
        await conn.ExecuteAsync("DELETE FROM dbo.CourseInCertification WHERE Course_pkid = @coursePkid", new { coursePkid }, tx);
        var certs = request.CertificationPkids.Distinct()
            .Select(certificationPkid => new { coursePkid, certificationPkid }).ToList();
        if (certs.Count > 0)
            await conn.ExecuteAsync(
                "INSERT INTO dbo.CourseInCertification (Course_pkid, Certification_pkid) VALUES (@coursePkid, @certificationPkid)",
                certs, tx);

        await conn.ExecuteAsync("DELETE FROM dbo.CourseJobCategories WHERE Course_pkid = @coursePkid", new { coursePkid }, tx);
        var jobs = request.JobCategoryPkids.Distinct()
            .Select(jobCategoryPkid => new { coursePkid, jobCategoryPkid }).ToList();
        if (jobs.Count > 0)
            await conn.ExecuteAsync(
                "INSERT INTO dbo.CourseJobCategories (Course_pkid, JobCategory_pkid) VALUES (@coursePkid, @jobCategoryPkid)",
                jobs, tx);
    }

    private static void AddDate(StringBuilder sql, DynamicParameters p, string clause, string name, DateOnly? value)
    {
        if (!value.HasValue) return;
        sql.Append(" AND ").Append(clause);
        p.Add(name, value.Value.ToDateTime(TimeOnly.MinValue), DbType.Date);
    }

    private static string EscapeLike(string value) =>
        value.Replace("[", "[[]").Replace("%", "[%]").Replace("_", "[_]");
}
