using System.Net;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using CMS.API.Models;

namespace CMS.API.Tests;

/// <summary>Endpoint tests for /api/courses (fresh in-memory repository per test).</summary>
public class CoursesApiTests : IDisposable
{
    private const string Base = "/api/courses";
    private readonly CmsApiFactory _factory = new();
    private readonly HttpClient _client;

    public CoursesApiTests() => _client = _factory.CreateClient();

    public void Dispose()
    {
        _client.Dispose();
        _factory.Dispose();
    }

    private static CourseRequest NewRequest() => new()
    {
        Title = "  Kubernetes 實戰  ", OfficialTitle = "   ", CourseId = " K8S-01 ", ProdCourseId = "K8S",
        FriendlyUrl = "k8s", DisplayOrder = 3, PartnerPkid = 1, CourseGroupPkid = null, PublishStatusPkid = 1,
        ScheduleOn = new DateOnly(2026, 12, 15), ScheduleOff = new DateOnly(2036, 12, 15), Hour = 21,
        ListPrice = 15000, LearningCredit = 2.5m, CanRepeat = true, Outline = "\n第一章\n第二章\n",
        CertificationPkids = [3, 5, 3], JobCategoryPkids = [15],
    };

    // ---- list / filter ----

    [Fact]
    public async Task GetAll_OrdersByDisplayOrderThenPkidDescending_WithNavObjects()
    {
        var rows = await _client.GetFromJsonAsync<List<Course>>(Base);

        Assert.NotNull(rows);
        Assert.Equal([101, 102, 100, 103], rows.Select(r => r.Pkid));
        var az = rows.Single(r => r.Pkid == 100);
        Assert.Equal("Microsoft", az.Partner!.Name);
        Assert.Equal("ITIL系列認證", az.CourseGroup!.Description);
        Assert.Equal("上架中", az.PublishStatus!.Description);
        Assert.Equal(new DateOnly(2025, 1, 10), az.ScheduleOn);
        Assert.Equal(2, az.FaqCount);
        Assert.Null(rows.Single(r => r.Pkid == 101).CourseGroup); // nullable FK
    }

    [Fact]
    public async Task GetAll_ListOmitsLongTextAndNnLists_AndSendsDatesAsIsoStrings()
    {
        var json = JsonNode.Parse(await _client.GetStringAsync(Base))!.AsArray();
        var az = json.Single(n => (int)n!["pkid"]! == 100)!;

        Assert.Null(az["outline"]);
        Assert.Null(az["certifications"]);
        Assert.Equal("2025-01-10", (string?)az["scheduleOn"]);
    }

    [Theory]
    [InlineData("az-900", new[] { 100 })]           // CourseId, case-insensitive
    [InlineData("CCNA01", new[] { 101 })]           // ProdCourseId
    [InlineData("Administering", new[] { 101 })]    // OfficialTitle
    [InlineData("rh124", new[] { 103 })]            // FriendlyUrl / CourseId
    [InlineData("100%", new[] { 101 })]             // LIKE wildcard taken literally
    [InlineData("PMP_", new[] { 102 })]
    public async Task Query_ByKeyword(string keyword, int[] expected)
    {
        Assert.Equal(expected, (await PostQuery(new CourseQuery { Keyword = keyword })).Select(r => r.Pkid));
    }

    [Fact]
    public async Task Query_ByForeignKeys()
    {
        Assert.Equal([102, 100], (await PostQuery(new CourseQuery { PartnerPkid = 1 })).Select(r => r.Pkid));
        Assert.Equal([102], (await PostQuery(new CourseQuery { CourseGroupPkid = 31 })).Select(r => r.Pkid));
        Assert.Equal([101], (await PostQuery(new CourseQuery { PublishStatusPkid = 1 })).Select(r => r.Pkid));
    }

    [Fact]
    public async Task Query_ByNnLinks()
    {
        Assert.Equal([101], (await PostQuery(new CourseQuery { CertificationPkid = 5 })).Select(r => r.Pkid));
        Assert.Equal([100, 103], (await PostQuery(new CourseQuery { JobCategoryPkid = 1 })).Select(r => r.Pkid));
    }

    [Fact]
    public async Task Query_ByCanRepeat()
    {
        Assert.Equal([102, 100], (await PostQuery(new CourseQuery { CanRepeat = true })).Select(r => r.Pkid));
        Assert.Equal([101, 103], (await PostQuery(new CourseQuery { CanRepeat = false })).Select(r => r.Pkid));
    }

    [Fact]
    public async Task Query_ByDateRanges_InclusiveAndAcceptsIsoStrings()
    {
        var on = await PostRaw(new { scheduleOnFrom = "2025-01-10", scheduleOnTo = "2025-09-01" });
        Assert.Equal([100, 103], on.Select(r => r.Pkid));

        var off = await PostRaw(new { scheduleOffTo = "2026-06-01" });
        Assert.Equal([101], off.Select(r => r.Pkid));

        var both = await PostRaw(new { scheduleOnFrom = "2025-01-01", scheduleOffFrom = "2036-01-01" });
        Assert.Equal([102], both.Select(r => r.Pkid));
    }

    [Fact]
    public async Task Query_EmptyFilter_ReturnsAll()
    {
        Assert.Equal(4, (await PostQuery(new CourseQuery())).Count);
    }

    // ---- view ----

    [Fact]
    public async Task GetById_ReturnsLongTextAndNnLists()
    {
        var c = await _client.GetFromJsonAsync<Course>($"{Base}/100");

        Assert.Equal("Azure 基礎", c!.Title);
        Assert.Equal("az-900", c.FriendlyUrl);
        Assert.Equal("大綱內容", c.Outline);
        Assert.Equal(["Microsoft Certified Technology Speclist"], c.Certifications!.Select(x => x.Title));
        Assert.Equal([1, 16], c.JobCategories!.Select(x => (int)x.Pkid).Order());
        Assert.Equal(1.5m, c.LearningCredit);
    }

    [Theory]
    [InlineData("99")]
    [InlineData("abc")]
    public async Task GetById_Unknown_Returns404(string id)
    {
        Assert.Equal(HttpStatusCode.NotFound, (await _client.GetAsync($"{Base}/{id}")).StatusCode);
    }

    // ---- add ----

    [Fact]
    public async Task Create_ReturnsCreated_TrimsText_AndSavesNnLinks()
    {
        var request = NewRequest();
        request.Pkid = 999; // IDENTITY: ignored

        var response = await _client.PostAsJsonAsync(Base, request);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var created = await response.Content.ReadFromJsonAsync<Course>();
        Assert.Equal(5000, created!.Pkid);
        Assert.Equal("Kubernetes 實戰", created.Title);
        Assert.Equal("K8S-01", created.CourseId);
        Assert.Null(created.OfficialTitle);           // blank → null
        Assert.Equal("第一章\n第二章", created.Outline);
        Assert.Null(created.CourseGroup);
        Assert.Equal(new DateOnly(2026, 12, 15), created.ScheduleOn);
        Assert.EndsWith($"{Base}/5000", response.Headers.Location?.ToString(), StringComparison.OrdinalIgnoreCase);

        var links = _factory.Courses.Links(5000)!.Value;
        Assert.Equal([3, 5], links.Certs);            // de-duplicated
        Assert.Equal([(short)15], links.Jobs);
    }

    [Fact]
    public async Task Create_AcceptsIsoDateStrings()
    {
        var body = new
        {
            title = "x", courseId = "X1", prodCourseId = "X1", friendlyUrl = "x", partnerPkid = 1,
            publishStatusPkid = 1, scheduleOn = "2026-01-31", scheduleOff = "2036-01-31",
        };

        var response = await _client.PostAsJsonAsync(Base, body);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var json = JsonNode.Parse(await response.Content.ReadAsStringAsync())!;
        Assert.Equal("2026-01-31", (string?)json["scheduleOn"]);
        Assert.Equal("2036-01-31", (string?)json["scheduleOff"]);
    }

    public static TheoryData<string, Action<CourseRequest>> InvalidRequests => new()
    {
        { "title blank", r => r.Title = "  " },
        { "title too long", r => r.Title = new string('x', 201) },
        { "courseId missing", r => r.CourseId = "" },
        { "prodCourseId too long", r => r.ProdCourseId = new string('x', 51) },
        { "friendlyUrl missing", r => r.FriendlyUrl = "" },
        { "partner missing", r => r.PartnerPkid = 0 },
        { "publish status missing", r => r.PublishStatusPkid = 0 },
        { "scheduleOn missing", r => r.ScheduleOn = null },
        { "scheduleOff missing", r => r.ScheduleOff = null },
        { "off before on", r => r.ScheduleOff = r.ScheduleOn!.Value.AddDays(-1) },
        { "negative hour", r => r.Hour = -1 },
        { "price fraction", r => r.ListPrice = 10.5m },
        { "credit two decimals", r => r.LearningCredit = 1.25m },
        { "material too long", r => r.Material = new string('x', 501) },
        { "note too long", r => r.Note = new string('x', 4001) },
    };

    [Theory]
    [MemberData(nameof(InvalidRequests))]
    public async Task Create_Invalid_Returns400(string _, Action<CourseRequest> mutate)
    {
        var request = NewRequest();
        mutate(request);

        var response = await _client.PostAsJsonAsync(Base, request);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Create_SameDayOnAndOff_Succeeds()
    {
        var request = NewRequest();
        request.ScheduleOff = request.ScheduleOn;

        Assert.Equal(HttpStatusCode.Created, (await _client.PostAsJsonAsync(Base, request)).StatusCode);
    }

    // ---- edit ----

    [Fact]
    public async Task Update_ChangesFields_AndReplacesNnLinks()
    {
        var request = NewRequest();
        request.Pkid = 100;
        request.CourseGroupPkid = 31;
        request.CertificationPkids = [];
        request.JobCategoryPkids = [15, 16];

        var response = await _client.PutAsJsonAsync(Base, request);
        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);

        var updated = await _client.GetFromJsonAsync<Course>($"{Base}/100");
        Assert.Equal("Kubernetes 實戰", updated!.Title);
        Assert.Equal("專案管理實務應用系列", updated.CourseGroup!.Description);
        Assert.Empty(updated.Certifications!);
        Assert.Equal([15, 16], updated.JobCategories!.Select(j => (int)j.Pkid).Order());
    }

    [Fact]
    public async Task Update_ClearsNullableCourseGroup()
    {
        var request = NewRequest();
        request.Pkid = 102;
        request.CourseGroupPkid = null;

        Assert.Equal(HttpStatusCode.NoContent, (await _client.PutAsJsonAsync(Base, request)).StatusCode);
        Assert.Null((await _client.GetFromJsonAsync<Course>($"{Base}/102"))!.CourseGroup);
    }

    [Fact]
    public async Task Update_Unknown_Returns404()
    {
        var request = NewRequest();
        request.Pkid = 99;

        Assert.Equal(HttpStatusCode.NotFound, (await _client.PutAsJsonAsync(Base, request)).StatusCode);
    }

    [Fact]
    public async Task Update_Invalid_Returns400()
    {
        var request = NewRequest();
        request.Pkid = 100;
        request.ScheduleOff = new DateOnly(2000, 1, 1);

        Assert.Equal(HttpStatusCode.BadRequest, (await _client.PutAsJsonAsync(Base, request)).StatusCode);
    }

    // ---- delete ----

    [Fact]
    public async Task Delete_RemovesCourseAndItsNnLinks()
    {
        Assert.NotNull(_factory.Courses.Links(101));

        var response = await _client.DeleteAsync($"{Base}/101");

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _client.GetAsync($"{Base}/101")).StatusCode);
        Assert.Null(_factory.Courses.Links(101));
    }

    [Theory]
    [InlineData(100, "課程問答 2 筆")]
    [InlineData(102, "相關連結 3 筆")]
    [InlineData(103, "熱門課程 1 筆")]
    public async Task Delete_InUse_Returns409AndKeepsRow(int pkid, string expected)
    {
        var response = await _client.DeleteAsync($"{Base}/{pkid}");

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        var body = await response.Content.ReadAsStringAsync();
        Assert.Contains("使用中", body);
        Assert.Contains(expected, body);
        Assert.Equal(HttpStatusCode.OK, (await _client.GetAsync($"{Base}/{pkid}")).StatusCode);
    }

    [Fact]
    public async Task Delete_Unknown_Returns404()
    {
        Assert.Equal(HttpStatusCode.NotFound, (await _client.DeleteAsync($"{Base}/99")).StatusCode);
    }

    // ---- lookups ----

    [Fact]
    public async Task Lookups_Certifications_ReturnsPkidAndTitle()
    {
        var rows = await _client.GetFromJsonAsync<List<CertificationLookup>>("/api/lookups/certifications");

        Assert.Equal(3, rows!.Count);
        Assert.Equal("Cisco Certified CCNA", rows[0].Title);
    }

    [Fact]
    public async Task Lookups_JobCategories_ReturnsPkidAndDescription()
    {
        var rows = await _client.GetFromJsonAsync<List<JobCategoryLookup>>("/api/lookups/jobCategories");

        Assert.Equal(3, rows!.Count);
        Assert.Equal(rows.Select(r => r.Description).Order(StringComparer.Ordinal), rows.Select(r => r.Description));
    }

    private async Task<List<Course>> PostQuery(CourseQuery query) => await PostRaw(query);

    private async Task<List<Course>> PostRaw(object body)
    {
        var response = await _client.PostAsJsonAsync($"{Base}/query", body);
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<List<Course>>())!;
    }
}
