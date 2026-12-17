using System.ComponentModel.DataAnnotations;

namespace CMS.API.Models;

/// <summary>
/// FeaturedPromoItem write DTO. Pkid is IDENTITY: ignored on create, used as the key on update.
/// (ScheduleOn, TrainingCenterPkid, Slot) is unique.
/// </summary>
public class FeaturedPromoItemRequest
{
    public int? Pkid { get; set; }

    [Required]
    public DateOnly? ScheduleOn { get; set; }

    [Range(1, short.MaxValue)]
    public short TrainingCenterPkid { get; set; }

    [Range(FeaturedPromoItemSlots.Min, FeaturedPromoItemSlots.Max)]
    public byte Slot { get; set; }

    [Range(1, int.MaxValue)]
    public int PromotionPkid { get; set; }

    [Required, StringLength(100)]
    public string Topic { get; set; } = string.Empty;

    [Required, StringLength(300)]
    public string Description { get; set; } = string.Empty;
}

/// <summary>Body of PUT /api/featuredPromoItems/{id}/slot.</summary>
public class FeaturedPromoItemSlotRequest
{
    [Range(FeaturedPromoItemSlots.Min, FeaturedPromoItemSlots.Max)]
    public byte Slot { get; set; }
}

/// <summary>Each TrainingCenter shows up to three promos a day.</summary>
public static class FeaturedPromoItemSlots
{
    public const int Min = 1;
    public const int Max = 3;
}
