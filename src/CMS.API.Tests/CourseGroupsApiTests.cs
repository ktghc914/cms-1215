using System.Net;
using System.Net.Http.Json;
using CMS.API.Models;

namespace CMS.API.Tests;

/// <summary>Endpoint tests for /api/courseGroups (fresh in-memory repository per test).</summary>
public class CourseGroupsApiTests : IDisposable
{
    private const string Base = "/api/courseGroups";
    private readonly CmsApiFactory _factory = new();
    private readonly HttpClient _client;

    public CourseGroupsApiTests() => _client = _factory.CreateClient();

    public void Dispose()
    {
        _client.Dispose();
        _factory.Dispose();
    }

    // ---- list / filter ----

    [Fact]
    public async Task GetAll_ReturnsAllOrderedByPkidDescending()
    {
        var rows = await _client.GetFromJsonAsync<List<CourseGroup>>(Base);

        Assert.NotNull(rows);
        Assert.Equal([70, 52, 38, 31, 15], rows.Select(r => (int)r.Pkid));
        var itil = rows.Single(r => r.Pkid == 15);
        Assert.Equal(21, itil.CourseCount);
        Assert.Equal(1, itil.PartnerCourseGroupCount);
        Assert.Equal(22, itil.InUseCount);
    }

    [Theory]
    [InlineData("ITIL", new[] { 15 })]
    [InlineData("itil", new[] { 15 })]           // case-insensitive
    [InlineData("系列", new[] { 52, 38, 31, 15 })]
    [InlineData("100%", new[] { 70 })]           // LIKE wildcard taken literally
    [InlineData("_工作", new[] { 70 })]
    public async Task Query_ByKeyword_MatchesDescription(string keyword, int[] expected)
    {
        var result = await PostQuery(new CourseGroupQuery { Keyword = keyword });

        Assert.Equal(expected, result.Select(r => (int)r.Pkid));
    }

    [Fact]
    public async Task Query_EmptyFilter_ReturnsAll()
    {
        Assert.Equal(5, (await PostQuery(new CourseGroupQuery())).Count);
    }

    // ---- view ----

    [Fact]
    public async Task GetById_ReturnsCourseGroup()
    {
        var row = await _client.GetFromJsonAsync<CourseGroup>($"{Base}/52");

        Assert.Equal("數位手繪系列", row!.Description);
        Assert.Equal(0, row.CourseCount);
        Assert.Equal(2, row.PartnerCourseGroupCount);
    }

    [Theory]
    [InlineData("99")]
    [InlineData("40000")]
    [InlineData("abc")]
    public async Task GetById_Unknown_Returns404(string id)
    {
        var response = await _client.GetAsync($"{Base}/{id}");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    // ---- add ----

    [Fact]
    public async Task Create_ReturnsCreatedWithIdentityPkidAndLocation()
    {
        var response = await _client.PostAsJsonAsync(Base,
            new CourseGroupRequest { Pkid = 999, Description = "  Kubernetes系列  " }); // pkid ignored: IDENTITY

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var created = await response.Content.ReadFromJsonAsync<CourseGroup>();
        Assert.Equal(300, created!.Pkid);
        Assert.Equal("Kubernetes系列", created.Description); // trimmed
        Assert.EndsWith($"{Base}/300", response.Headers.Location?.ToString(), StringComparison.OrdinalIgnoreCase);

        var fetched = await _client.GetFromJsonAsync<CourseGroup>($"{Base}/300");
        Assert.Equal("Kubernetes系列", fetched!.Description);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData(null)]
    public async Task Create_MissingDescription_Returns400(string? description)
    {
        var response = await _client.PostAsJsonAsync(Base, new { Description = description });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Create_DescriptionTooLong_Returns400()
    {
        var response = await _client.PostAsJsonAsync(Base,
            new CourseGroupRequest { Description = new string('x', 101) });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Create_DescriptionAtMaxLength_Succeeds()
    {
        var response = await _client.PostAsJsonAsync(Base,
            new CourseGroupRequest { Description = new string('x', 100) });

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
    }

    // ---- edit ----

    [Fact]
    public async Task Update_ChangesDescription()
    {
        var response = await _client.PutAsJsonAsync(Base,
            new CourseGroupRequest { Pkid = 38, Description = " 網頁設計系列 " });
        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);

        var updated = await _client.GetFromJsonAsync<CourseGroup>($"{Base}/38");
        Assert.Equal("網頁設計系列", updated!.Description);
    }

    [Fact]
    public async Task Update_Unknown_Returns404()
    {
        var response = await _client.PutAsJsonAsync(Base,
            new CourseGroupRequest { Pkid = 99, Description = "x" });

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task Update_MissingDescription_Returns400()
    {
        var response = await _client.PutAsJsonAsync(Base,
            new CourseGroupRequest { Pkid = 38, Description = "" });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    // ---- delete ----

    [Fact]
    public async Task Delete_RemovesCourseGroup()
    {
        var response = await _client.DeleteAsync($"{Base}/38");
        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);

        var after = await _client.GetAsync($"{Base}/38");
        Assert.Equal(HttpStatusCode.NotFound, after.StatusCode);
    }

    [Theory]
    [InlineData(15)] // courses + partner course groups
    [InlineData(31)] // courses only
    [InlineData(52)] // partner course groups only
    public async Task Delete_InUse_Returns409AndKeepsRow(int pkid)
    {
        var response = await _client.DeleteAsync($"{Base}/{pkid}");
        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Contains("使用中", await response.Content.ReadAsStringAsync());

        var after = await _client.GetAsync($"{Base}/{pkid}");
        Assert.Equal(HttpStatusCode.OK, after.StatusCode);
    }

    [Fact]
    public async Task Delete_Unknown_Returns404()
    {
        var response = await _client.DeleteAsync($"{Base}/99");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    // ---- lookups ----

    [Fact]
    public async Task Lookups_CourseGroups_ReturnsSlimListOrderedByDescription()
    {
        var rows = await _client.GetFromJsonAsync<List<CourseGroupLookup>>("/api/lookups/courseGroups");

        Assert.Equal(5, rows!.Count);
        Assert.Equal(rows.Select(r => r.Description).Order(StringComparer.Ordinal), rows.Select(r => r.Description));
        Assert.Equal(70, rows[0].Pkid);
    }

    private async Task<List<CourseGroup>> PostQuery(CourseGroupQuery query)
    {
        var response = await _client.PostAsJsonAsync($"{Base}/query", query);
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<List<CourseGroup>>())!;
    }
}
