using System.Net;
using System.Net.Http.Json;
using CMS.API.Models;

namespace CMS.API.Tests;

/// <summary>Endpoint tests for /api/partners (fresh in-memory repository per test).</summary>
public class PartnersApiTests : IDisposable
{
    private const string Base = "/api/partners";
    private readonly CmsApiFactory _factory = new();
    private readonly HttpClient _client;

    public PartnersApiTests() => _client = _factory.CreateClient();

    public void Dispose()
    {
        _client.Dispose();
        _factory.Dispose();
    }

    // ---- list / filter ----

    [Fact]
    public async Task GetAll_ReturnsAllOrderedByDisplayOrderThenPkid()
    {
        var rows = await _client.GetFromJsonAsync<List<Partner>>(Base);

        Assert.NotNull(rows);
        Assert.Equal([123, 107, 131], rows.Select(r => (int)r.Pkid));
        Assert.Equal(12, rows.Single(r => r.Pkid == 107).CourseCount);
    }

    [Theory]
    [InlineData("國際", 107)]          // Name
    [InlineData("fortinet", 123)]      // AppKey, case-insensitive
    [InlineData("國際標準", 107)]       // NameOnPartnerMenu
    [InlineData("iso.svg", 107)]       // ImageFilename
    public async Task Query_ByKeyword_MatchesStringColumns(string keyword, int expected)
    {
        var result = await PostQuery(new PartnerQuery { Keyword = keyword });

        Assert.Equal([expected], result.Select(r => (int)r.Pkid));
    }

    [Fact]
    public async Task Query_EmptyFilter_ReturnsAll()
    {
        Assert.Equal(3, (await PostQuery(new PartnerQuery())).Count);
    }

    // ---- view ----

    [Fact]
    public async Task GetById_ReturnsPartner()
    {
        var row = await _client.GetFromJsonAsync<Partner>($"{Base}/131");

        Assert.Equal("OffSec", row!.Name);
        Assert.Null(row.ImageFilename);
        Assert.Equal(2, row.Promotion2Count);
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
        var request = NewRequest();
        request.Pkid = 999; // ignored: IDENTITY

        var response = await _client.PostAsJsonAsync(Base, request);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var created = await response.Content.ReadFromJsonAsync<Partner>();
        Assert.Equal(200, created!.Pkid);
        Assert.EndsWith($"{Base}/200", response.Headers.Location?.ToString(), StringComparison.OrdinalIgnoreCase);

        var fetched = await _client.GetFromJsonAsync<Partner>($"{Base}/200");
        Assert.Equal("微軟課程", fetched!.Name);
        Assert.Equal("MS", fetched.AppKey);
        Assert.Equal(5, fetched.DisplayOrder);
    }

    [Fact]
    public async Task Create_BlankImageFilename_StoredAsNull()
    {
        var request = NewRequest();
        request.ImageFilename = "  ";

        var response = await _client.PostAsJsonAsync(Base, request);

        var created = await response.Content.ReadFromJsonAsync<Partner>();
        Assert.Null(created!.ImageFilename);
    }

    public static TheoryData<Action<PartnerRequest>> InvalidRequests => new()
    {
        r => r.Name = "",
        r => r.AppKey = "",
        r => r.NameOnPartnerMenu = "",
        r => r.NameOnCourseDetailPage = "",
        r => r.Name = new string('x', 51),
        r => r.AppKey = new string('x', 11),
        r => r.NameOnPartnerMenu = new string('x', 201),
        r => r.NameOnCourseDetailPage = new string('x', 51),
        r => r.ImageFilename = new string('x', 51),
        r => r.DisplayOrder = -1,
    };

    [Theory]
    [MemberData(nameof(InvalidRequests))]
    public async Task Create_InvalidFields_Returns400(Action<PartnerRequest> mutate)
    {
        var request = NewRequest();
        mutate(request);

        var response = await _client.PostAsJsonAsync(Base, request);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    // ---- edit ----

    [Fact]
    public async Task Update_ChangesFields()
    {
        var request = NewRequest();
        request.Pkid = 123;
        request.ImageFilename = null;

        var response = await _client.PutAsJsonAsync(Base, request);
        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);

        var updated = await _client.GetFromJsonAsync<Partner>($"{Base}/123");
        Assert.Equal("微軟課程", updated!.Name);
        Assert.Equal("Microsoft", updated.NameOnPartnerMenu);
        Assert.Null(updated.ImageFilename);
    }

    [Fact]
    public async Task Update_Unknown_Returns404()
    {
        var request = NewRequest();
        request.Pkid = 99;

        var response = await _client.PutAsJsonAsync(Base, request);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task Update_MissingName_Returns400()
    {
        var request = NewRequest();
        request.Pkid = 123;
        request.Name = "";

        var response = await _client.PutAsJsonAsync(Base, request);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    // ---- delete ----

    [Fact]
    public async Task Delete_RemovesPartner()
    {
        var response = await _client.DeleteAsync($"{Base}/123");
        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);

        var after = await _client.GetAsync($"{Base}/123");
        Assert.Equal(HttpStatusCode.NotFound, after.StatusCode);
    }

    [Theory]
    [InlineData(107)] // has courses
    [InlineData(131)] // has promotions
    public async Task Delete_InUse_Returns409AndKeepsRow(int pkid)
    {
        var response = await _client.DeleteAsync($"{Base}/{pkid}");
        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);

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
    public async Task Lookups_Partners_ReturnsSlimListOrderedByDisplayOrderThenName()
    {
        var rows = await _client.GetFromJsonAsync<List<PartnerLookup>>("/api/lookups/partners");

        Assert.NotNull(rows);
        Assert.Equal([123, 131, 107], rows.Select(r => (int)r.Pkid));
        Assert.Equal("OffSec", rows[1].Name);
    }

    private async Task<List<Partner>> PostQuery(PartnerQuery query)
    {
        var response = await _client.PostAsJsonAsync($"{Base}/query", query);
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<List<Partner>>())!;
    }

    private static PartnerRequest NewRequest() => new()
    {
        Name = "微軟課程", AppKey = "MS", NameOnPartnerMenu = "Microsoft",
        NameOnCourseDetailPage = "Microsoft", DisplayOrder = 5, ImageFilename = "ms.svg",
    };
}
