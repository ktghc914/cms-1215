namespace CMS.API.Models;

/// <summary>
/// Slim Promotion2 projection for the FeaturedPromoItem PromoCode lookup.
/// Topic / Description prefill a new item; they are null when used as a nav object.
/// </summary>
public class PromotionLookup
{
    public int Pkid { get; set; }
    public string PromoCode { get; set; } = string.Empty;
    public string? Topic { get; set; }
    public string? Description { get; set; }
}
