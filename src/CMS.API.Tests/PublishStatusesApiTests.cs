using System.Net;
using System.Net.Http.Json;
using CMS.API.Models;

namespace CMS.API.Tests;

/// <summary>Endpoint tests for /api/publishStatuses (fresh in-memory repository per test).</summary>
public class PublishStatusesApiTests : IDisposable
{
    private const string Base = "/api/publishStatuses";
    private readonly CmsApiFactory _factory = new();
    private readonly HttpClient _client;

    public PublishStatusesApiTests() => _client = _factory.CreateClient();

    public void Dispose()
    {
        _client.Dispose();
        _factory.Dispose();
    }

    // ---- list / filter ----

    [Fact]
    public async Task GetAll_ReturnsAllOrderedByPkid()
    {
        var rows = await _client.GetFromJsonAsync<List<PublishStatus>>(Base);

        Assert.NotNull(rows);
        Assert.Equal([1, 2, 3], rows.Select(r => (int)r.Pkid));
        Assert.Equal(5, rows.Single(r => r.Pkid == 2).CourseCount);
    }

    [Fact]
    public async Task Query_ByKeyword_MatchesDescription()
    {
        var result = await PostQuery(new PublishStatusQuery { Keyword = "上架" });

        Assert.Equal([2], result.Select(r => (int)r.Pkid));
    }

    [Fact]
    public async Task Query_ByBoolFlags_Filters()
    {
        Assert.Equal([1], (await PostQuery(new PublishStatusQuery { IsDraft = true })).Select(r => (int)r.Pkid));
        Assert.Equal([1, 3], (await PostQuery(new PublishStatusQuery { IsPublished = false })).Select(r => (int)r.Pkid));
        Assert.Equal([3], (await PostQuery(new PublishStatusQuery { IsDiscontinued = true })).Select(r => (int)r.Pkid));
    }

    [Fact]
    public async Task Query_EmptyFilter_ReturnsAll()
    {
        Assert.Equal(3, (await PostQuery(new PublishStatusQuery())).Count);
    }

    // ---- view ----

    [Fact]
    public async Task GetById_ReturnsStatus()
    {
        var row = await _client.GetFromJsonAsync<PublishStatus>($"{Base}/3");

        Assert.Equal("已下架", row!.Description);
        Assert.True(row.IsDiscontinued);
    }

    [Theory]
    [InlineData("99")]
    [InlineData("300")]
    [InlineData("abc")]
    public async Task GetById_Unknown_Returns404(string id)
    {
        var response = await _client.GetAsync($"{Base}/{id}");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    // ---- add ----

    [Fact]
    public async Task Create_ReturnsCreatedWithLocation()
    {
        var response = await _client.PostAsJsonAsync(Base, NewRequest(9));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.EndsWith($"{Base}/9", response.Headers.Location?.ToString(), StringComparison.OrdinalIgnoreCase);

        var fetched = await _client.GetFromJsonAsync<PublishStatus>($"{Base}/9");
        Assert.Equal("審核中", fetched!.Description);
        Assert.True(fetched.IsDraft);
    }

    [Fact]
    public async Task Create_DuplicatePkid_Returns409()
    {
        var response = await _client.PostAsJsonAsync(Base, NewRequest(1));

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
    }

    [Theory]
    [InlineData(9, "")]
    [InlineData(0, "審核中")]
    public async Task Create_InvalidFields_Returns400(byte pkid, string description)
    {
        var request = NewRequest(pkid);
        request.Description = description;

        var response = await _client.PostAsJsonAsync(Base, request);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Create_DescriptionTooLong_Returns400()
    {
        var request = NewRequest(9);
        request.Description = new string('x', 51);

        var response = await _client.PostAsJsonAsync(Base, request);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Theory]
    [InlineData("isDraft")]
    [InlineData("isPublished")]
    [InlineData("isDiscontinued")]
    public async Task Create_OmittingAStatusFlag_Returns400(string omitted)
    {
        var body = new Dictionary<string, object>
        {
            ["pkid"] = 9, ["description"] = "審核中", ["isDraft"] = false, ["isPublished"] = false, ["isDiscontinued"] = false,
        };
        body.Remove(omitted);

        var response = await _client.PostAsJsonAsync(Base, body);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    // ---- edit ----

    [Fact]
    public async Task Update_ChangesFields()
    {
        var request = new PublishStatusRequest { Pkid = 1, Description = "草稿(新)", IsDraft = false, IsPublished = true, IsDiscontinued = false };

        var response = await _client.PutAsJsonAsync(Base, request);
        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);

        var updated = await _client.GetFromJsonAsync<PublishStatus>($"{Base}/1");
        Assert.Equal("草稿(新)", updated!.Description);
        Assert.False(updated.IsDraft);
        Assert.True(updated.IsPublished);
    }

    [Fact]
    public async Task Update_Unknown_Returns404()
    {
        var response = await _client.PutAsJsonAsync(Base, NewRequest(99));

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task Update_MissingDescription_Returns400()
    {
        var request = NewRequest(1);
        request.Description = "";

        var response = await _client.PutAsJsonAsync(Base, request);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    // ---- delete ----

    [Fact]
    public async Task Delete_RemovesStatus()
    {
        var response = await _client.DeleteAsync($"{Base}/3");
        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);

        var after = await _client.GetAsync($"{Base}/3");
        Assert.Equal(HttpStatusCode.NotFound, after.StatusCode);
    }

    [Fact]
    public async Task Delete_InUse_Returns409AndKeepsRow()
    {
        var response = await _client.DeleteAsync($"{Base}/2");
        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);

        var after = await _client.GetAsync($"{Base}/2");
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
    public async Task Lookups_PublishStatuses_ReturnsSlimListOrderedByPkid()
    {
        var rows = await _client.GetFromJsonAsync<List<PublishStatusLookup>>("/api/lookups/publishStatuses");

        Assert.NotNull(rows);
        Assert.Equal([1, 2, 3], rows.Select(r => (int)r.Pkid));
        Assert.Equal("草稿", rows[0].Description);
    }

    private async Task<List<PublishStatus>> PostQuery(PublishStatusQuery query)
    {
        var response = await _client.PostAsJsonAsync($"{Base}/query", query);
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<List<PublishStatus>>())!;
    }

    private static PublishStatusRequest NewRequest(byte pkid) => new()
    {
        Pkid = pkid, Description = "審核中", IsDraft = true, IsPublished = false, IsDiscontinued = false,
    };
}
