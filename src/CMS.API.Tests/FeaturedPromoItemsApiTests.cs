using System.Net;
using System.Net.Http.Json;
using CMS.API.Models;

namespace CMS.API.Tests;

/// <summary>Endpoint tests for /api/featuredPromoItems and its lookups (fresh in-memory repository per test).</summary>
public class FeaturedPromoItemsApiTests : IDisposable
{
    private const string Base = "/api/featuredPromoItems";
    private static readonly DateOnly Monday = FakeFeaturedPromoItemRepository.Monday;

    private readonly CmsApiFactory _factory = new();
    private readonly HttpClient _client;

    public FeaturedPromoItemsApiTests() => _client = _factory.CreateClient();

    public void Dispose()
    {
        _client.Dispose();
        _factory.Dispose();
    }

    // ---- week (Mon–Sun) ScheduleOn filter ----

    [Theory]
    [InlineData(0)] // Monday
    [InlineData(3)] // Thursday
    [InlineData(6)] // Sunday
    public async Task Query_WeekOf_AnyDay_ReturnsThatMondayToSundayWeek(int offset)
    {
        var rows = await PostQuery(new FeaturedPromoItemQuery { WeekOf = Monday.AddDays(offset) });

        Assert.Equal([1, 2, 3, 6, 4, 5], rows.Select(r => r.Pkid));
        Assert.All(rows, r => Assert.InRange(r.ScheduleOn, Monday, Monday.AddDays(6)));
    }

    [Fact]
    public async Task Query_WeekOf_ExcludesTheSundayBeforeAndTheMondayAfter()
    {
        var rows = await PostQuery(new FeaturedPromoItemQuery { WeekOf = Monday });

        Assert.DoesNotContain(rows, r => r.Pkid is 7 or 8);
    }

    [Fact]
    public async Task Query_WeekOf_IsRequired()
    {
        var response = await _client.PostAsJsonAsync($"{Base}/query", new { trainingCenterPkid = 1 });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Theory]
    [InlineData("2026-03-16", "2026-03-16", "2026-03-22")] // Monday
    [InlineData("2026-03-22", "2026-03-16", "2026-03-22")] // Sunday belongs to the week before it, not after
    [InlineData("2026-01-01", "2025-12-29", "2026-01-04")] // spans a year boundary
    public void WeekRange_IsMondayThroughSunday(string day, string monday, string sunday)
    {
        Assert.Equal((DateOnly.Parse(monday), DateOnly.Parse(sunday)), FeaturedPromoItemQuery.WeekRange(DateOnly.Parse(day)));
    }

    // ---- TrainingCenter (tab) filter ----

    [Fact]
    public async Task Query_TrainingCenter_ReturnsOnlyThatCenterOrderedByDayThenSlot()
    {
        var rows = await PostQuery(new FeaturedPromoItemQuery { WeekOf = Monday, TrainingCenterPkid = 1 });

        Assert.Equal([1, 2, 3, 4, 5], rows.Select(r => r.Pkid));
        Assert.All(rows, r => Assert.Equal(1, r.TrainingCenterPkid));
        Assert.Equal([1, 2, 3], rows.Where(r => r.ScheduleOn == Monday).Select(r => (int)r.Slot));
    }

    [Fact]
    public async Task Query_TrainingCenterWithNoItems_ReturnsEmpty()
    {
        Assert.Empty(await PostQuery(new FeaturedPromoItemQuery { WeekOf = Monday, TrainingCenterPkid = 54 }));
    }

    [Fact]
    public async Task Query_ResolvesPromotionPkidToPromoCodeAndTrainingCenterName()
    {
        var row = (await PostQuery(new FeaturedPromoItemQuery { WeekOf = Monday, TrainingCenterPkid = 2 })).Single();

        Assert.Equal(3401, row.PromotionPkid);
        Assert.Equal("20251204_SkillTrainAI", row.Promotion!.PromoCode);
        Assert.Equal("新竹", row.TrainingCenter!.Name);
    }

    // ---- view ----

    [Fact]
    public async Task GetById_ReturnsItem()
    {
        var row = await _client.GetFromJsonAsync<FeaturedPromoItem>($"{Base}/3");

        Assert.Equal(Monday, row!.ScheduleOn);
        Assert.Equal(3, row.Slot);
        Assert.Equal("20251215_n8n", row.Promotion!.PromoCode);
        Assert.Equal("n8n自動化三部曲", row.Topic);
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
    public async Task Create_ReturnsCreatedWithIdentityPkidAndLocation()
    {
        var request = NewRequest();
        request.Pkid = 999; // ignored: IDENTITY

        var response = await _client.PostAsJsonAsync(Base, request);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var created = await response.Content.ReadFromJsonAsync<FeaturedPromoItem>();
        Assert.Equal(9000, created!.Pkid);
        Assert.Equal($"/api/featuredPromoItems/{created.Pkid}", response.Headers.Location!.AbsolutePath);
        Assert.Equal("251211_GoogleAI", created.Promotion!.PromoCode);
        Assert.Equal("Google AI工具一次掌握", created.Topic); // trimmed
    }

    [Fact]
    public async Task Create_TakenSlot_Returns409()
    {
        var request = NewRequest();
        request.ScheduleOn = Monday;
        request.Slot = 2;

        var response = await _client.PostAsJsonAsync(Base, request);

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Contains("251211_GoogleAI", await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Create_SameSlotOnAnotherCenter_IsAllowed()
    {
        var request = NewRequest();
        request.ScheduleOn = Monday;
        request.TrainingCenterPkid = 54;
        request.Slot = 1;

        Assert.Equal(HttpStatusCode.Created, (await _client.PostAsJsonAsync(Base, request)).StatusCode);
    }

    [Fact]
    public async Task Create_UnknownPromotion_Returns400()
    {
        var request = NewRequest();
        request.PromotionPkid = 1;

        var response = await _client.PostAsJsonAsync(Base, request);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Contains("促銷代碼", await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Create_UnknownTrainingCenter_Returns400()
    {
        var request = NewRequest();
        request.TrainingCenterPkid = 99;

        Assert.Equal(HttpStatusCode.BadRequest, (await _client.PostAsJsonAsync(Base, request)).StatusCode);
    }

    public static TheoryData<Action<FeaturedPromoItemRequest>> InvalidRequests => new()
    {
        r => r.Slot = 0,
        r => r.Slot = 4,
        r => r.Topic = "   ",
        r => r.Topic = new string('x', 101),
        r => r.Description = "",
        r => r.Description = new string('x', 301),
        r => r.ScheduleOn = null,
        r => r.PromotionPkid = 0,
    };

    [Theory]
    [MemberData(nameof(InvalidRequests))]
    public async Task Create_InvalidRequest_Returns400(Action<FeaturedPromoItemRequest> breakIt)
    {
        var request = NewRequest();
        breakIt(request);

        Assert.Equal(HttpStatusCode.BadRequest, (await _client.PostAsJsonAsync(Base, request)).StatusCode);
    }

    // ---- edit ----

    [Fact]
    public async Task Update_ChangesPromotionAndText()
    {
        var request = await RequestFor(2);
        request.PromotionPkid = 3403;
        request.Topic = "新主題";
        request.Description = "新說明";

        Assert.Equal(HttpStatusCode.NoContent, (await _client.PutAsJsonAsync(Base, request)).StatusCode);

        var row = await _client.GetFromJsonAsync<FeaturedPromoItem>($"{Base}/2");
        Assert.Equal("20251215_n8n", row!.Promotion!.PromoCode);
        Assert.Equal("新主題", row.Topic);
        Assert.Equal(2, row.Slot);
    }

    [Fact]
    public async Task Update_OntoAnotherItemsSlot_Returns409()
    {
        var request = await RequestFor(2);
        request.Slot = 1;

        Assert.Equal(HttpStatusCode.Conflict, (await _client.PutAsJsonAsync(Base, request)).StatusCode);
    }

    [Fact]
    public async Task Update_Unknown_Returns404()
    {
        var request = NewRequest();
        request.Pkid = 12345;

        Assert.Equal(HttpStatusCode.NotFound, (await _client.PutAsJsonAsync(Base, request)).StatusCode);
    }

    // ---- + / − slot moves ----

    [Fact]
    public async Task MoveSlot_SwapsWithTheItemInTheTargetSlot()
    {
        var response = await _client.PutAsJsonAsync($"{Base}/1/slot", new FeaturedPromoItemSlotRequest { Slot = 2 });

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal(2, (await _client.GetFromJsonAsync<FeaturedPromoItem>($"{Base}/1"))!.Slot);
        Assert.Equal(1, (await _client.GetFromJsonAsync<FeaturedPromoItem>($"{Base}/2"))!.Slot);
        Assert.Equal(3, (await _client.GetFromJsonAsync<FeaturedPromoItem>($"{Base}/3"))!.Slot);
    }

    [Fact]
    public async Task MoveSlot_IntoAnEmptySlot_JustMoves()
    {
        var response = await _client.PutAsJsonAsync($"{Base}/4/slot", new FeaturedPromoItemSlotRequest { Slot = 2 });

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        var tuesday = await PostQuery(new FeaturedPromoItemQuery { WeekOf = Monday, TrainingCenterPkid = 1 });
        Assert.Equal([2], tuesday.Where(r => r.ScheduleOn == Monday.AddDays(1)).Select(r => (int)r.Slot));
    }

    [Fact]
    public async Task MoveSlot_DoesNotTouchOtherCentersOrDays()
    {
        await _client.PutAsJsonAsync($"{Base}/6/slot", new FeaturedPromoItemSlotRequest { Slot = 2 });

        Assert.Equal(2, (await _client.GetFromJsonAsync<FeaturedPromoItem>($"{Base}/6"))!.Slot);
        Assert.Equal(1, (await _client.GetFromJsonAsync<FeaturedPromoItem>($"{Base}/1"))!.Slot);
        Assert.Equal(2, (await _client.GetFromJsonAsync<FeaturedPromoItem>($"{Base}/2"))!.Slot);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(4)]
    public async Task MoveSlot_OutOfRange_Returns400(int slot)
    {
        var response = await _client.PutAsJsonAsync($"{Base}/1/slot", new { slot });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task MoveSlot_Unknown_Returns404()
    {
        var response = await _client.PutAsJsonAsync($"{Base}/99/slot", new FeaturedPromoItemSlotRequest { Slot = 2 });

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    // ---- delete ----

    [Fact]
    public async Task Delete_RemovesItem()
    {
        Assert.Equal(HttpStatusCode.NoContent, (await _client.DeleteAsync($"{Base}/3")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _client.GetAsync($"{Base}/3")).StatusCode);
    }

    [Fact]
    public async Task Delete_Unknown_Returns404()
    {
        Assert.Equal(HttpStatusCode.NotFound, (await _client.DeleteAsync($"{Base}/99")).StatusCode);
    }

    // ---- lookups: TrainingCenter tabs, PromoCode search / resolve ----

    [Fact]
    public async Task LookupTrainingCenters_ReturnsTabsInDisplayOrder()
    {
        var rows = await _client.GetFromJsonAsync<List<TrainingCenterLookup>>("/api/lookups/trainingCenters");

        Assert.Equal(["台北", "新竹", "線上研討會"], rows!.Select(r => r.Name));
    }

    [Fact]
    public async Task LookupPromotions_ByKeyword_ReturnsContainingCodesWithTopic()
    {
        var rows = (await _client.GetFromJsonAsync<List<PromotionLookup>>("/api/lookups/promotions?keyword=ai"))!;

        Assert.Equal(["251211_GoogleAI", "20251204_SkillTrainAI"], rows.Select(r => r.PromoCode));
        Assert.Equal("Google AI工具一次掌握", rows[0].Topic);
    }

    [Fact]
    public async Task LookupPromotions_ExactMatchComesFirst()
    {
        var rows = await _client.GetFromJsonAsync<List<PromotionLookup>>("/api/lookups/promotions?keyword=20251204_SkillTrainAI");

        Assert.Equal("20251204_SkillTrainAI", rows![0].PromoCode);
    }

    [Theory]
    [InlineData("")]
    [InlineData("%20%20")]
    public async Task LookupPromotions_BlankKeyword_ReturnsEmpty(string keyword)
    {
        var rows = await _client.GetFromJsonAsync<List<PromotionLookup>>($"/api/lookups/promotions?keyword={keyword}");

        Assert.Empty(rows!);
    }

    [Fact]
    public async Task LookupPromotionByCode_Found_ReturnsPkidTopicAndDescription()
    {
        var row = await _client.GetFromJsonAsync<PromotionLookup>(
            $"/api/lookups/promotions/byCode?code={Uri.EscapeDataString(" 20251215_n8n ")}");

        Assert.Equal(3403, row!.Pkid);
        Assert.Equal("n8n自動化三部曲", row.Topic);
        Assert.Equal("從自動化新手到企業級AI架構師", row.Description);
    }

    [Fact]
    public async Task LookupPromotionByCode_PercentInCode_IsMatchedLiterally()
    {
        var row = await _client.GetFromJsonAsync<PromotionLookup>(
            $"/api/lookups/promotions/byCode?code={Uri.EscapeDataString("50%_OFF")}");

        Assert.Equal(3404, row!.Pkid);
    }

    [Theory]
    [InlineData("nope")]
    [InlineData("")]
    public async Task LookupPromotionByCode_Unknown_Returns404(string code)
    {
        var response = await _client.GetAsync($"/api/lookups/promotions/byCode?code={code}");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    // ---- helpers ----

    private async Task<List<FeaturedPromoItem>> PostQuery(FeaturedPromoItemQuery query)
    {
        var response = await _client.PostAsJsonAsync($"{Base}/query", query);
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<List<FeaturedPromoItem>>())!;
    }

    private async Task<FeaturedPromoItemRequest> RequestFor(int pkid)
    {
        var row = (await _client.GetFromJsonAsync<FeaturedPromoItem>($"{Base}/{pkid}"))!;
        return new FeaturedPromoItemRequest
        {
            Pkid = row.Pkid, ScheduleOn = row.ScheduleOn, TrainingCenterPkid = row.TrainingCenterPkid,
            Slot = row.Slot, PromotionPkid = row.PromotionPkid, Topic = row.Topic, Description = row.Description,
        };
    }

    /// <summary>Valid new item: Wednesday of the seeded week, 台北, slot 1 (free).</summary>
    private static FeaturedPromoItemRequest NewRequest() => new()
    {
        ScheduleOn = Monday.AddDays(2),
        TrainingCenterPkid = 1,
        Slot = 1,
        PromotionPkid = 3402,
        Topic = "  Google AI工具一次掌握 ",
        Description = "不需技術基礎！",
    };
}
