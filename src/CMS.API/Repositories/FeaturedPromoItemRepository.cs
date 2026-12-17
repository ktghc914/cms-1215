using System.Data;
using System.Text;
using CMS.API.Auditing;
using CMS.API.Data;
using CMS.API.Models;
using Dapper;

namespace CMS.API.Repositories;

public class FeaturedPromoItemRepository(IDbConnectionFactory db, IRowAuditWriter audit) : IFeaturedPromoItemRepository
{
    private const string TableName = "FeaturedPromoItem";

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
        conn.Open();
        using var tx = conn.BeginTransaction();

        var pkid = await conn.ExecuteScalarAsync<int>("""
            INSERT INTO dbo.FeaturedPromoItem (ScheduleOn, TrainingCenter_pkid, Slot, Promotion_pkid, Topic, Description)
            VALUES (@ScheduleOn, @TrainingCenterPkid, @Slot, @PromotionPkid, @Topic, @Description);
            SELECT CAST(SCOPE_IDENTITY() AS int);
            """, Parameters(request), tx);
        var created = (await QueryItemsAsync(conn, $"{Select} WHERE f.pkid = @pkid", new { pkid }, tx)).Single();
        await audit.LogInsertAsync(TableName, created, tx);

        tx.Commit();
        return created;
    }

    public async Task<bool> UpdateAsync(FeaturedPromoItemRequest request)
    {
        using var conn = db.CreateConnection();
        conn.Open();
        using var tx = conn.BeginTransaction();

        var before = await SnapshotAsync(conn, tx, request.Pkid ?? 0);
        if (before is null) return false;

        await conn.ExecuteAsync("""
            UPDATE dbo.FeaturedPromoItem
            SET ScheduleOn = @ScheduleOn, TrainingCenter_pkid = @TrainingCenterPkid, Slot = @Slot,
                Promotion_pkid = @PromotionPkid, Topic = @Topic, Description = @Description
            WHERE pkid = @Pkid
            """, Parameters(request), tx);
        var after = (await SnapshotAsync(conn, tx, request.Pkid ?? 0))!;
        await audit.LogUpdateAsync(TableName, before, after, tx);

        tx.Commit();
        return true;
    }

    public async Task<bool> DeleteAsync(int pkid)
    {
        using var conn = db.CreateConnection();
        conn.Open();
        using var tx = conn.BeginTransaction();

        var row = await SnapshotAsync(conn, tx, pkid);
        if (row is null) return false;

        await conn.ExecuteAsync("DELETE FROM dbo.FeaturedPromoItem WHERE pkid = @pkid", new { pkid }, tx);
        await audit.LogDeleteAsync(TableName, row, tx);

        tx.Commit();
        return true;
    }

    /// <summary>Moves the item to <paramref name="toSlot"/>; writes one Update audit row per row whose Slot changed.</summary>
    public async Task<bool> MoveToSlotAsync(int pkid, byte toSlot)
    {
        using var conn = db.CreateConnection();
        conn.Open();
        using var tx = conn.BeginTransaction();

        var item = await SnapshotAsync(conn, tx, pkid);
        if (item is null) return false;

        var occupant = await conn.QuerySingleOrDefaultAsync<FeaturedPromoItem>($"""
            {SnapshotSelect}
            WHERE ScheduleOn = @ScheduleOn AND TrainingCenter_pkid = @TrainingCenterPkid AND Slot = @toSlot
              AND pkid <> @pkid
            """, new { item.ScheduleOn, item.TrainingCenterPkid, toSlot, pkid }, tx);

        // One UPDATE moves the item and gives the occupant of toSlot (if any) the item's old slot,
        // so the unique (ScheduleOn, TrainingCenter_pkid, Slot) key is never violated mid-swap.
        await conn.ExecuteAsync("""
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
            """, new { pkid, toSlot }, tx);

        foreach (var moved in occupant is null ? [item] : new[] { item, occupant })
        {
            var after = (await SnapshotAsync(conn, tx, moved.Pkid))!;
            await audit.LogUpdateAsync(TableName, moved, after, tx);   // nothing written when Slot did not change
        }

        tx.Commit();
        return true;
    }

    /// <summary>Audit snapshot: the table's own columns only (nav objects stay null), row-locked.</summary>
    private const string SnapshotSelect = """
        SELECT pkid AS Pkid, ScheduleOn, TrainingCenter_pkid AS TrainingCenterPkid, Slot,
               Promotion_pkid AS PromotionPkid, Topic, Description
        FROM dbo.FeaturedPromoItem WITH (UPDLOCK, HOLDLOCK)
        """;

    private static Task<FeaturedPromoItem?> SnapshotAsync(IDbConnection conn, IDbTransaction tx, int pkid) =>
        conn.QuerySingleOrDefaultAsync<FeaturedPromoItem>($"{SnapshotSelect} WHERE pkid = @pkid", new { pkid }, tx);

    private static object Parameters(FeaturedPromoItemRequest r) => new
    {
        Pkid = r.Pkid ?? 0,
        ScheduleOn = r.ScheduleOn!.Value,
        r.TrainingCenterPkid,
        r.Slot,
        r.PromotionPkid,
        r.Topic,
        r.Description,
    };

    private static Task<IEnumerable<FeaturedPromoItem>> QueryItemsAsync(
        IDbConnection conn, string sql, object? param, IDbTransaction? tx = null) =>
        conn.QueryAsync<FeaturedPromoItem, TrainingCenterLookup, PromotionLookup, FeaturedPromoItem>(
            sql,
            (item, center, promotion) =>
            {
                item.TrainingCenter = center;
                item.Promotion = promotion;
                return item;
            },
            param,
            tx,
            splitOn: SplitOn);
}
