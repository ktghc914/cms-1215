using CMS.API.Models;

namespace CMS.API.Repositories;

public interface IFeaturedPromoItemRepository
{
    Task<IEnumerable<FeaturedPromoItem>> QueryAsync(FeaturedPromoItemQuery query);
    Task<FeaturedPromoItem?> GetByIdAsync(int pkid);

    /// <summary>The item in a (day, center, slot) position, if any — the unique key.</summary>
    Task<FeaturedPromoItem?> GetBySlotAsync(DateOnly scheduleOn, short trainingCenterPkid, byte slot);

    Task<bool> TrainingCenterExistsAsync(short pkid);
    Task<bool> PromotionExistsAsync(int pkid);

    Task<FeaturedPromoItem> CreateAsync(FeaturedPromoItemRequest request);
    Task<bool> UpdateAsync(FeaturedPromoItemRequest request);
    Task<bool> DeleteAsync(int pkid);

    /// <summary>
    /// Moves an item to <paramref name="toSlot"/> on the same day and center, swapping with the item
    /// already there (if any) in one statement. False when the item does not exist.
    /// </summary>
    Task<bool> MoveToSlotAsync(int pkid, byte toSlot);
}
