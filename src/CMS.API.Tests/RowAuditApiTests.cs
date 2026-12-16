using System.Net;
using System.Net.Http.Json;
using CMS.API.Models;

namespace CMS.API.Tests;

/// <summary>Endpoint tests for GET /api/rowaudit (fresh in-memory audit rows per test).</summary>
public class RowAuditApiTests : IDisposable
{
    private const string Base = "/api/rowaudit";
    private readonly CmsApiFactory _factory = new();
    private readonly HttpClient _client;

    public RowAuditApiTests()
    {
        _client = _factory.CreateClient();
        Seed("Course", "123", "Insert", "alice", new DateTime(2026, 6, 1, 9, 0, 0), "Python 入門");
        Seed("Course", "123", "Update", "bob", new DateTime(2026, 6, 4, 14, 30, 0), "Title,Hours");
        Seed("Course", "123", "Update", "alice", new DateTime(2026, 6, 2, 10, 15, 0), "Hours");
        Seed("Course", "12", "Insert", "carol", new DateTime(2026, 6, 3, 8, 0, 0), "Other course");   // other pkid
        Seed("Course", "1234", "Insert", "carol", new DateTime(2026, 6, 3, 8, 0, 0), "Other course"); // prefix
        Seed("Partner", "123", "Delete", "dave", new DateTime(2026, 6, 5, 8, 0, 0), "Same pkid, other table");
    }

    public void Dispose()
    {
        _client.Dispose();
        _factory.Dispose();
    }

    private void Seed(string table, string pk, string action, string user, DateTime at, string? desc) =>
        _factory.RowAudits.Rows.Enqueue(new RowAudit
        {
            TableName = table, PrimaryKeyValues = pk, ActionType = action,
            UserName = user, DateTime = at, ActionDesc = desc,
        });

    private Task<List<RowAuditEntry>?> Get(string tableName, int pkid) =>
        _client.GetFromJsonAsync<List<RowAuditEntry>>($"{Base}?tableName={tableName}&pkid={pkid}");

    [Fact]
    public async Task Get_FiltersByTableNameAndPkid_NewestFirst()
    {
        var rows = (await Get("Course", 123))!;

        Assert.Equal(
            [new DateTime(2026, 6, 4, 14, 30, 0), new DateTime(2026, 6, 2, 10, 15, 0), new DateTime(2026, 6, 1, 9, 0, 0)],
            rows.Select(r => r.DateTime));
        Assert.Equal(["bob", "alice", "alice"], rows.Select(r => r.UserName));
        Assert.Equal(["Update", "Update", "Insert"], rows.Select(r => r.ActionType));
        Assert.Equal(["Title,Hours", "Hours", "Python 入門"], rows.Select(r => r.ActionDesc));
    }

    [Fact]
    public async Task Get_ReturnsOnlyTheFourFields()
    {
        var json = await _client.GetStringAsync($"{Base}?tableName=Partner&pkid=123");

        Assert.Equal(
            """[{"dateTime":"2026-06-05T08:00:00","userName":"dave","actionType":"Delete","actionDesc":"Same pkid, other table"}]""",
            json);
    }

    [Fact]
    public async Task Get_SameInstant_LaterWrittenRowFirst()
    {
        var at = new DateTime(2026, 7, 1, 12, 0, 0);
        Seed("CourseGroup", "5", "Insert", "alice", at, "first");
        Seed("CourseGroup", "5", "Update", "alice", at, "second");

        var rows = await Get("CourseGroup", 5);

        Assert.Equal(["second", "first"], rows!.Select(r => r.ActionDesc));
    }

    [Fact]
    public async Task Get_NoHistory_ReturnsEmptyList()
    {
        Assert.Empty((await Get("Course", 999))!);
        Assert.Empty((await Get("AppRole", 123))!);
    }

    [Theory]
    [InlineData("?pkid=123")]                 // tableName missing
    [InlineData("?tableName=Course")]         // pkid missing
    [InlineData("?tableName=Course&pkid=x")]  // pkid not a number
    public async Task Get_InvalidQuery_Returns400(string query)
    {
        var response = await _client.GetAsync(Base + query);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Get_Anonymous_Returns401()
    {
        using var anon = _factory.CreateAnonymousClient();

        var response = await anon.GetAsync($"{Base}?tableName=Course&pkid=123");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }
}
