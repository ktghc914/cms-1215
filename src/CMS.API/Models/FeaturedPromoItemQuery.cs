using System.ComponentModel.DataAnnotations;

namespace CMS.API.Models;

/// <summary>FeaturedPromoItem search DTO: one TrainingCenter tab, one Monday–Sunday week.</summary>
public class FeaturedPromoItemQuery
{
    /// <summary>TrainingCenter tab; null means every center.</summary>
    public short? TrainingCenterPkid { get; set; }

    /// <summary>Any day of the wanted week; the filter covers that week's Monday through Sunday.</summary>
    [Required]
    public DateOnly? WeekOf { get; set; }

    /// <summary>Monday and Sunday of the week containing <paramref name="day"/>.</summary>
    public static (DateOnly Monday, DateOnly Sunday) WeekRange(DateOnly day)
    {
        var monday = day.AddDays(-(((int)day.DayOfWeek + 6) % 7));
        return (monday, monday.AddDays(6));
    }
}
