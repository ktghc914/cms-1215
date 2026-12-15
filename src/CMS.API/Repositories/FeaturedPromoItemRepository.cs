using System.Data;
using System.Text;
using CMS.API.Data;
using CMS.API.Models;
using Dapper;

namespace CMS.API.Repositories;

public class FeaturedPromoItemRepository(IDbConnectionFactory db) : IFeaturedPromoItemRepository
{
    private const string Select = """
        SELECT f.pkid AS Pkid, f.ScheduleOn, f.TrainingCenter_pkid AS TrainingCenterPkid, f.Slot,
               f.Promotion_pkid AS PromotionPkid, f.Topic, f.Description,
               t.pkid AS Pkid, t.Name,
               p.pkid AS Pkid, p.PromoCode
        FROM dbo.FeaturedPromoItem f
        JOIN dbo.TrainingCenter t ON t.pkid = f.TrainingCenter_pkid
        JOIN dbo.Promotion2 p ON p.pkid = f.Promotion_pkid
        """;

    private const string OrderBy = " ORDER BY f.ScheduleOn, t.DisplayOrder, f.TrainingCenter_pkid, f.Slot";
    private const string SplitOn = "Pkid,Pkid";

    public async Task<IEnumerable<FeaturedPromoItem>> QueryAsync(FeaturedPromoItemQuery query)
    {
        var sql = new StringBuilder(Select).Append(" WHERE 1 = 1");
        var p = new DynamicParameters();

        if (query.WeekOf is { } weekOf)
        {
            var (monday, sunday) = FeaturedPromoItemQuery.WeekRange(weekOf);
            sql.Append(" AND f.ScheduleOn BETWEEN @Monday AND @Sunday");
            p.Add("Monday", monday);
            p.Add("Sunday", sunday);
        }
        if (query.TrainingCenterPkid.HasValue)
        {
            sql.Append(" AND f.TrainingCenter_pkid = @TrainingCenterPkid");
            p.Add("TrainingCenterPkid", query.TrainingCenterPkid);
        }
        sql.Append(OrderBy);

        using var conn = db.CreateConnection();
        return await QueryItemsAsync(conn, sql.ToString(), p);
    }

    public async Task<FeaturedPromoItem?> GetByIdAsync(int pkid)
    {
        using var conn = db.CreateConnection();
        return (await QueryItemsAsync(conn, $"{Select} WHERE f.pkid = @pkid", new { pkid })).SingleOrDefault();
    }

    public async Task<FeaturedPromoItem?> GetBySlotAsync(DateOnly scheduleOn, short trainingCenterPkid, byte slot)
    {
        using var conn = db.CreateConnection();
        return (await QueryItemsAsync(conn, $"""
            {Select}
            WHERE f.ScheduleOn = @scheduleOn AND f.TrainingCenter_pkid = @trainingCenterPkid AND f.Slot = @slot
            """, new { scheduleOn, trainingCenterPkid, slot })).SingleOrDefault();
    }

    public async Task<bool> TrainingCenterExistsAsync(short pkid)
    {
        using var conn = db.CreateConnection();
        return await conn.ExecuteScalarAsync<bool>(
            "SELECT CAST(COUNT(*) AS bit) FROM dbo.TrainingCenter WHERE pkid = @pkid", new { pkid });
    }

    public async Task<bool> PromotionExistsAsync(int pkid)
    {
        using var conn = db.CreateConnection();
        return await conn.ExecuteScalarAsync<bool>(
            "SELECT CAST(COUNT(*) AS bit) FROM dbo.Promotion2 WHERE pkid = @pkid", new { pkid });
    }

    public async Task<FeaturedPromoItem> CreateAsync(FeaturedPromoItemRequest request)
    {
        using var conn = db.CreateConnection();
        var pkid = await conn.ExecuteScalarAsync<int>("""
            INSERT INTO dbo.FeaturedPromoItem (ScheduleOn, TrainingCenter_pkid, Slot, Promotion_pkid, Topic, Description)
            VALUES (@ScheduleOn, @TrainingCenterPkid, @Slot, @PromotionPkid, @Topic, @Description);
            SELECT CAST(SCOPE_IDENTITY() AS int);
            """, Parameters(request));
        return (await QueryItemsAsync(conn, $"{Select} WHERE f.pkid = @pkid", new { pkid })).Single();
    }

    public async Task<bool> UpdateAsync(FeaturedPromoItemRequest request)
    {
        using var conn = db.CreateConnection();
        var rows = await conn.ExecuteAsync("""
            UPDATE dbo.FeaturedPromoItem
            SET ScheduleOn = @ScheduleOn, TrainingCenter_pkid = @TrainingCenterPkid, Slot = @Slot,
                Promotion_pkid = @PromotionPkid, Topic = @Topic, Description = @Description
            WHERE pkid = @Pkid
            """, Parameters(request));
        return rows > 0;
    }

    public async Task<bool> DeleteAsync(int pkid)
    {
        using var conn = db.CreateConnection();
        return await conn.ExecuteAsync("DELETE FROM dbo.FeaturedPromoItem WHERE pkid = @pkid", new { pkid }) > 0;
    }

    public async Task<bool> MoveToSlotAsync(int pkid, byte toSlot)
    {
        // One UPDATE moves the item and gives the occupant of toSlot (if any) the item's old slot,
        // so the unique (ScheduleOn, TrainingCenter_pkid, Slot) key is never violated mid-swap.
        using var conn = db.CreateConnection();
        var rows = await conn.ExecuteAsync("""
            WITH src AS (
                SELECT pkid, ScheduleOn, TrainingCenter_pkid, Slot
                FROM dbo.FeaturedPromoItem WITH (UPDLOCK, HOLDLOCK)
                WHERE pkid = @pkid
            )
            UPDATE f
            SET Slot = CASE WHEN f.pkid = src.pkid THEN @toSlot ELSE src.Slot END
            FROM dbo.FeaturedPromoItem f
            JOIN src ON f.ScheduleOn = src.ScheduleOn AND f.TrainingCenter_pkid = src.TrainingCenter_pkid
            WHERE f.pkid = src.pkid OR f.Slot = @toSlot
            """, new { pkid, toSlot });
        return rows > 0;
    }

    private static object Parameters(FeaturedPromoItemRequest r) => new
    {
        r.Pkid,
        ScheduleOn = r.ScheduleOn!.Value,
        r.TrainingCenterPkid,
        r.Slot,
        r.PromotionPkid,
        r.Topic,
        r.Description,
    };

    private static Task<IEnumerable<FeaturedPromoItem>> QueryItemsAsync(IDbConnection conn, string sql, object? param) =>
        conn.QueryAsync<FeaturedPromoItem, TrainingCenterLookup, PromotionLookup, FeaturedPromoItem>(
            sql,
            (item, center, promotion) =>
            {
                item.TrainingCenter = center;
                item.Promotion = promotion;
                return item;
            },
            param,
            splitOn: SplitOn);
}
