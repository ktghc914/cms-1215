using CMS.API.Models;
using CMS.API.Repositories;

namespace CMS.API.Tests;

/// <summary>In-memory IFeaturedPromoItemRepository (plus the TrainingCenter / Promotion2 rows it points at).</summary>
public class FakeFeaturedPromoItemRepository : IFeaturedPromoItemRepository
{
    public static readonly TrainingCenterLookup[] TrainingCenters =
    [
        new() { Pkid = 1, Name = "台北" },
        new() { Pkid = 2, Name = "新竹" },
        new() { Pkid = 54, Name = "線上研討會" },
    ];

    public static readonly PromotionLookup[] Promotions =
    [
        new() { Pkid = 3401, PromoCode = "20251204_SkillTrainAI", Topic = "成為能AI協作的程式設計師", Description = "轉職就業養成班" },
        new() { Pkid = 3402, PromoCode = "251211_GoogleAI", Topic = "Google AI工具一次掌握", Description = "不需技術基礎！" },
        new() { Pkid = 3403, PromoCode = "20251215_n8n", Topic = "n8n自動化三部曲", Description = "從自動化新手到企業級AI架構師" },
        new() { Pkid = 3404, PromoCode = "50%_OFF", Topic = "半價", Description = "LIKE 萬用字元測試" },
    ];

    /// <summary>Monday of the seeded week.</summary>
    public static readonly DateOnly Monday = new(2026, 3, 16);

    private readonly List<FeaturedPromoItem> _rows;
    private readonly object _lock = new();
    private int _nextPkid = 9000;

    public FakeFeaturedPromoItemRepository()
    {
        _rows =
        [
            Row(1, Monday, 1, 1, 3401),
            Row(2, Monday, 1, 2, 3402),
            Row(3, Monday, 1, 3, 3403),
            Row(4, Monday.AddDays(1), 1, 1, 3403),  // Tue
            Row(5, Monday.AddDays(6), 1, 1, 3402),  // Sun: last day of the week
            Row(6, Monday, 2, 1, 3401),             // 新竹
            Row(7, Monday.AddDays(-1), 1, 1, 3401), // Sun of the week before
            Row(8, Monday.AddDays(7), 1, 1, 3401),  // Mon of the week after
        ];
    }

    public Task<IEnumerable<FeaturedPromoItem>> QueryAsync(FeaturedPromoItemQuery query)
    {
        lock (_lock)
        {
            IEnumerable<FeaturedPromoItem> q = _rows;
            if (query.WeekOf is { } weekOf)
            {
                var (monday, sunday) = FeaturedPromoItemQuery.WeekRange(weekOf);
                q = q.Where(r => r.ScheduleOn >= monday && r.ScheduleOn <= sunday);
            }
            if (query.TrainingCenterPkid.HasValue)
                q = q.Where(r => r.TrainingCenterPkid == query.TrainingCenterPkid);

            return Task.FromResult<IEnumerable<FeaturedPromoItem>>(q
                .OrderBy(r => r.ScheduleOn).ThenBy(r => r.TrainingCenterPkid).ThenBy(r => r.Slot)
                .Select(Clone).ToList());
        }
    }

    public Task<FeaturedPromoItem?> GetByIdAsync(int pkid)
    {
        lock (_lock) return Task.FromResult(_rows.FirstOrDefault(r => r.Pkid == pkid) is { } r ? Clone(r) : null);
    }

    public Task<FeaturedPromoItem?> GetBySlotAsync(DateOnly scheduleOn, short trainingCenterPkid, byte slot)
    {
        lock (_lock)
            return Task.FromResult(_rows.FirstOrDefault(r =>
                r.ScheduleOn == scheduleOn && r.TrainingCenterPkid == trainingCenterPkid && r.Slot == slot) is { } r
                ? Clone(r)
                : null);
    }

    public Task<bool> TrainingCenterExistsAsync(short pkid) =>
        Task.FromResult(TrainingCenters.Any(t => t.Pkid == pkid));

    public Task<bool> PromotionExistsAsync(int pkid) =>
        Task.FromResult(Promotions.Any(p => p.Pkid == pkid));

    public Task<FeaturedPromoItem> CreateAsync(FeaturedPromoItemRequest request)
    {
        lock (_lock)
        {
            var row = new FeaturedPromoItem { Pkid = _nextPkid++ };
            Apply(row, request);
            _rows.Add(row);
            return Task.FromResult(Clone(row));
        }
    }

    public Task<bool> UpdateAsync(FeaturedPromoItemRequest request)
    {
        lock (_lock)
        {
            var row = _rows.FirstOrDefault(r => r.Pkid == request.Pkid);
            if (row is null) return Task.FromResult(false);
            Apply(row, request);
            return Task.FromResult(true);
        }
    }

    public Task<bool> DeleteAsync(int pkid)
    {
        lock (_lock) return Task.FromResult(_rows.RemoveAll(r => r.Pkid == pkid) > 0);
    }

    public Task<bool> MoveToSlotAsync(int pkid, byte toSlot)
    {
        lock (_lock)
        {
            var item = _rows.FirstOrDefault(r => r.Pkid == pkid);
            if (item is null) return Task.FromResult(false);
            var occupant = _rows.FirstOrDefault(r => r.ScheduleOn == item.ScheduleOn
                && r.TrainingCenterPkid == item.TrainingCenterPkid && r.Slot == toSlot);
            if (occupant is not null) occupant.Slot = item.Slot;
            item.Slot = toSlot;
            return Task.FromResult(true);
        }
    }

    // ---- lookups (used by the fake ILookupRepository) ----

    public static IEnumerable<PromotionLookup> SearchPromotions(string keyword, int take) =>
        Promotions
            .Where(p => p.PromoCode.Contains(keyword, StringComparison.OrdinalIgnoreCase))
            .OrderBy(p => p.PromoCode == keyword ? 0 : 1).ThenByDescending(p => p.Pkid)
            .Take(take).ToList();

    public static PromotionLookup? PromotionByCode(string code) =>
        Promotions.FirstOrDefault(p => string.Equals(p.PromoCode, code, StringComparison.OrdinalIgnoreCase));

    private static FeaturedPromoItem Row(int pkid, DateOnly day, short center, byte slot, int promotion)
    {
        var p = Promotions.Single(x => x.Pkid == promotion);
        return new FeaturedPromoItem
        {
            Pkid = pkid, ScheduleOn = day, TrainingCenterPkid = center, Slot = slot, PromotionPkid = promotion,
            Topic = p.Topic!, Description = p.Description!,
        };
    }

    private static void Apply(FeaturedPromoItem row, FeaturedPromoItemRequest r)
    {
        row.ScheduleOn = r.ScheduleOn!.Value;
        row.TrainingCenterPkid = r.TrainingCenterPkid;
        row.Slot = r.Slot;
        row.PromotionPkid = r.PromotionPkid;
        row.Topic = r.Topic;
        row.Description = r.Description;
    }

    /// <summary>Copies the row and fills the nav objects the way the SQL JOINs do.</summary>
    private static FeaturedPromoItem Clone(FeaturedPromoItem r) => new()
    {
        Pkid = r.Pkid, ScheduleOn = r.ScheduleOn, TrainingCenterPkid = r.TrainingCenterPkid, Slot = r.Slot,
        PromotionPkid = r.PromotionPkid, Topic = r.Topic, Description = r.Description,
        TrainingCenter = TrainingCenters.Where(t => t.Pkid == r.TrainingCenterPkid)
            .Select(t => new TrainingCenterLookup { Pkid = t.Pkid, Name = t.Name }).FirstOrDefault(),
        Promotion = Promotions.Where(p => p.Pkid == r.PromotionPkid)
            .Select(p => new PromotionLookup { Pkid = p.Pkid, PromoCode = p.PromoCode }).FirstOrDefault(),
    };
}
