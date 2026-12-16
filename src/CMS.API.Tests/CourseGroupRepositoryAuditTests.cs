using System.Data;
using System.Security.Claims;
using CMS.API.Auditing;
using CMS.API.Data;
using CMS.API.Models;
using CMS.API.Repositories;
using CMS.API.Security;
using Dapper;
using Microsoft.AspNetCore.Http;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;

namespace CMS.API.Tests;

/// <summary>
/// Integration tests: the real <see cref="CourseGroupRepository"/> + <see cref="RowAuditWriter"/> +
/// <see cref="RowAuditRepository"/> against the local CMS database. Each test creates its own rows and
/// <see cref="Dispose"/> removes them (and their RowAudit rows). Skipped when the database is unreachable.
/// </summary>
public class CourseGroupRepositoryAuditTests : IDisposable
{
    private const string TableName = "CourseGroup";
    private const string AuditUser = "Audit Tester";

    private readonly IDbConnectionFactory _db = TestDatabase.ConnectionFactory();
    private readonly HttpContextAccessor _accessor = new();
    private readonly List<short> _createdPkids = [];
    private readonly string _marker = $"AuditTest-{Guid.NewGuid():N}";

    public CourseGroupRepositoryAuditTests()
    {
        var identity = new ClaimsIdentity(
            [new Claim(JwtTokenService.UserIdClaim, "audit@example.com"), new Claim(JwtTokenService.UserNameClaim, AuditUser)],
            authenticationType: "Bearer", JwtTokenService.UserNameClaim, JwtTokenService.RoleClaim);
        _accessor.HttpContext = new DefaultHttpContext { User = new ClaimsPrincipal(identity) };
    }

    private CourseGroupRepository CreateRepository(IRowAuditWriter? writer = null) =>
        new(_db, writer ?? new RowAuditWriter(new RowAuditRepository(_db), _accessor, TimeProvider.System));

    private async Task<CourseGroup> CreateGroupAsync(string? description = null)
    {
        var created = await CreateRepository().CreateAsync(new CourseGroupRequest { Description = description ?? _marker });
        _createdPkids.Add(created.Pkid);
        return created;
    }

    private async Task<List<RowAudit>> AuditRowsAsync(short pkid)
    {
        using var conn = _db.CreateConnection();
        return (await conn.QueryAsync<RowAudit>("""
            SELECT TableName, UserName, PrimaryKeyValues, ActionType, ActionDesc, [DateTime]
            FROM dbo.RowAudit WHERE TableName = @TableName AND PrimaryKeyValues = @pk ORDER BY pkid
            """, new { TableName, pk = pkid.ToString() })).ToList();
    }

    private async Task<string?> DescriptionInDbAsync(short pkid)
    {
        using var conn = _db.CreateConnection();
        return await conn.ExecuteScalarAsync<string?>(
            "SELECT Description FROM dbo.CourseGroup WHERE pkid = @pkid", new { pkid });
    }

    // ---------------------------------------------------------------- Insert

    [DbFact]
    public async Task Create_writes_one_Insert_row_with_the_first_string_column()
    {
        var created = await CreateGroupAsync();

        var row = Assert.Single(await AuditRowsAsync(created.Pkid));
        Assert.Equal(TableName, row.TableName);
        Assert.Equal(RowAuditWriter.Insert, row.ActionType);
        Assert.Equal(_marker, row.ActionDesc);                       // Description = first string column
        Assert.Equal(created.Pkid.ToString(), row.PrimaryKeyValues);
        Assert.Equal(AuditUser, row.UserName);
        Assert.InRange(row.DateTime, DateTime.Now.AddMinutes(-5), DateTime.Now.AddMinutes(5));
    }

    [DbFact]
    public async Task Failed_create_leaves_no_row_and_no_audit_row()
    {
        var tooLong = _marker + new string('x', 200);                // Description is nvarchar(100)

        await Assert.ThrowsAsync<SqlException>(() => CreateRepository().CreateAsync(new CourseGroupRequest { Description = tooLong }));

        using var conn = _db.CreateConnection();
        Assert.Equal(0, await conn.ExecuteScalarAsync<int>(
            "SELECT COUNT(*) FROM dbo.CourseGroup WHERE Description LIKE @m + '%'", new { m = _marker }));
        // No identity value is known for the failed row, so check the whole table for our marker.
        Assert.Equal(0, await conn.ExecuteScalarAsync<int>(
            "SELECT COUNT(*) FROM dbo.RowAudit WHERE TableName = @TableName AND ActionDesc LIKE @m + '%'",
            new { TableName, m = _marker }));
    }

    // ---------------------------------------------------------------- Update

    [DbFact]
    public async Task Update_writes_an_Update_row_listing_exactly_the_changed_columns()
    {
        var created = await CreateGroupAsync();

        var ok = await CreateRepository().UpdateAsync(
            new CourseGroupRequest { Pkid = created.Pkid, Description = _marker + "-renamed" });

        Assert.True(ok);
        var rows = await AuditRowsAsync(created.Pkid);
        Assert.Equal([RowAuditWriter.Insert, RowAuditWriter.Update], rows.Select(r => r.ActionType));
        var update = rows[1];
        Assert.Equal("Description", update.ActionDesc);              // not Pkid, not the computed counts
        Assert.Equal(AuditUser, update.UserName);
        Assert.Equal(created.Pkid.ToString(), update.PrimaryKeyValues);
    }

    [DbFact]
    public async Task Update_that_changes_nothing_writes_no_Update_row()
    {
        var created = await CreateGroupAsync();

        Assert.True(await CreateRepository().UpdateAsync(
            new CourseGroupRequest { Pkid = created.Pkid, Description = created.Description }));

        Assert.Equal([RowAuditWriter.Insert], (await AuditRowsAsync(created.Pkid)).Select(r => r.ActionType));
    }

    [DbFact]
    public async Task Failed_update_rolls_back_and_writes_no_audit_row()
    {
        var created = await CreateGroupAsync();
        var tooLong = new string('x', 200);                          // Description is nvarchar(100)

        await Assert.ThrowsAsync<SqlException>(() => CreateRepository().UpdateAsync(
            new CourseGroupRequest { Pkid = created.Pkid, Description = tooLong }));

        Assert.Equal(_marker, await DescriptionInDbAsync(created.Pkid));
        Assert.Equal([RowAuditWriter.Insert], (await AuditRowsAsync(created.Pkid)).Select(r => r.ActionType));
    }

    [DbFact]
    public async Task Update_of_a_missing_row_returns_false_and_writes_no_audit_row()
    {
        var created = await CreateGroupAsync();
        Assert.True(await CreateRepository().DeleteAsync(created.Pkid));

        Assert.False(await CreateRepository().UpdateAsync(
            new CourseGroupRequest { Pkid = created.Pkid, Description = "anything" }));

        Assert.Equal([RowAuditWriter.Insert, RowAuditWriter.Delete],
            (await AuditRowsAsync(created.Pkid)).Select(r => r.ActionType));
    }

    [DbFact]
    public async Task When_the_audit_insert_fails_the_update_is_rolled_back()
    {
        var created = await CreateGroupAsync();

        await Assert.ThrowsAsync<InvalidOperationException>(() => CreateRepository(new ThrowingAuditWriter()).UpdateAsync(
            new CourseGroupRequest { Pkid = created.Pkid, Description = _marker + "-renamed" }));

        Assert.Equal(_marker, await DescriptionInDbAsync(created.Pkid));
    }

    // ---------------------------------------------------------------- Delete

    [DbFact]
    public async Task Delete_writes_a_Delete_row_with_the_first_string_column()
    {
        var created = await CreateGroupAsync();

        Assert.True(await CreateRepository().DeleteAsync(created.Pkid));

        Assert.Null(await DescriptionInDbAsync(created.Pkid));
        var rows = await AuditRowsAsync(created.Pkid);
        Assert.Equal([RowAuditWriter.Insert, RowAuditWriter.Delete], rows.Select(r => r.ActionType));
        Assert.Equal(_marker, rows[1].ActionDesc);
        Assert.Equal(AuditUser, rows[1].UserName);
    }

    [DbFact]
    public async Task Failed_delete_of_a_referenced_row_writes_no_audit_row()
    {
        var created = await CreateGroupAsync();
        using (var conn = _db.CreateConnection())
        {
            // A PartnerCourseGroup row makes the FK block the delete.
            await conn.ExecuteAsync("""
                INSERT INTO dbo.PartnerCourseGroup (Partner_pkid, CourseGroup_pkid, DisplayOrder, Description)
                SELECT TOP 1 pkid, @pkid, 0, @marker FROM dbo.Partner ORDER BY pkid
                """, new { pkid = created.Pkid, marker = _marker });
        }

        await Assert.ThrowsAsync<SqlException>(() => CreateRepository().DeleteAsync(created.Pkid));

        Assert.Equal(_marker, await DescriptionInDbAsync(created.Pkid));
        Assert.Equal([RowAuditWriter.Insert], (await AuditRowsAsync(created.Pkid)).Select(r => r.ActionType));
    }

    [DbFact]
    public async Task Delete_of_a_missing_row_returns_false_and_writes_no_audit_row()
    {
        Assert.False(await CreateRepository().DeleteAsync(short.MinValue));

        Assert.Empty(await AuditRowsAsync(short.MinValue));
    }

    // ---------------------------------------------------------------- cleanup

    public void Dispose()
    {
        if (!TestDatabase.IsAvailable) return;

        using var conn = _db.CreateConnection();
        var pks = _createdPkids.Select(p => p.ToString()).ToList();
        conn.Execute("DELETE FROM dbo.PartnerCourseGroup WHERE Description = @m", new { m = _marker });
        conn.Execute("DELETE FROM dbo.CourseGroup WHERE pkid IN @pkids", new { pkids = _createdPkids });
        conn.Execute("DELETE FROM dbo.RowAudit WHERE TableName = @TableName AND PrimaryKeyValues IN @pks",
            new { TableName, pks });
        GC.SuppressFinalize(this);
    }

    /// <summary>Simulates a failing audit insert (e.g. the RowAudit table is unavailable).</summary>
    private class ThrowingAuditWriter : IRowAuditWriter
    {
        public Task LogInsertAsync<T>(string tableName, T entity, IDbTransaction? transaction = null) where T : class =>
            throw new InvalidOperationException("audit failed");

        public Task LogUpdateAsync<T>(string tableName, T before, T after, IDbTransaction? transaction = null) where T : class =>
            throw new InvalidOperationException("audit failed");

        public Task LogDeleteAsync<T>(string tableName, T entity, IDbTransaction? transaction = null) where T : class =>
            throw new InvalidOperationException("audit failed");

        public Task LogJunctionUpdateAsync(string tableName, int pkid, string junctionName,
            IEnumerable<string> added, IEnumerable<string> removed, IDbTransaction? transaction = null) =>
            throw new InvalidOperationException("audit failed");
    }
}

/// <summary>The local CMS database used by repository integration tests (override with CMS_TEST_CONNECTION).</summary>
public static class TestDatabase
{
    public static readonly string ConnectionString =
        Environment.GetEnvironmentVariable("CMS_TEST_CONNECTION")
        ?? @"Server=.\SQLEXPRESS;Database=CMS;Trusted_Connection=True;TrustServerCertificate=True;Encrypt=False";

    private static readonly Lazy<bool> Available = new(() =>
    {
        try
        {
            using var conn = new SqlConnection(ConnectionString + ";Connect Timeout=3");
            conn.Open();
            return true;
        }
        catch (SqlException)
        {
            return false;
        }
    });

    public static bool IsAvailable => Available.Value;

    public static IDbConnectionFactory ConnectionFactory() => new SqlConnectionFactory(
        new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { ["ConnectionStrings:CMS"] = ConnectionString })
            .Build());
}

/// <summary>A [Fact] that is skipped when the local CMS database cannot be reached.</summary>
public sealed class DbFactAttribute : FactAttribute
{
    public DbFactAttribute()
    {
        if (!TestDatabase.IsAvailable)
            Skip = $"CMS database not reachable ({TestDatabase.ConnectionString}); set CMS_TEST_CONNECTION.";
    }
}
