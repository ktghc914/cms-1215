using CMS.API.Models;

namespace CMS.API.Repositories;

public interface ILookupRepository
{
    Task<IEnumerable<AppUserLookup>> GetAppUsersAsync();
    Task<IEnumerable<AppRoleLookup>> GetAppRolesAsync();
    Task<IEnumerable<PublishStatusLookup>> GetPublishStatusesAsync();
    Task<IEnumerable<PartnerLookup>> GetPartnersAsync();
    Task<IEnumerable<CourseGroupLookup>> GetCourseGroupsAsync();
    Task<IEnumerable<CertificationLookup>> GetCertificationsAsync();
    Task<IEnumerable<JobCategoryLookup>> GetJobCategoriesAsync();
    Task<IEnumerable<TrainingCenterLookup>> GetTrainingCentersAsync();

    /// <summary>Promotions whose PromoCode contains <paramref name="keyword"/>; exact match first, then newest.</summary>
    Task<IEnumerable<PromotionLookup>> SearchPromotionsAsync(string keyword, int take);

    /// <summary>The promotion with exactly this PromoCode (unique), or null.</summary>
    Task<PromotionLookup?> GetPromotionByCodeAsync(string promoCode);

    /// <summary>MenuGroups for the MenuItem group filter / select, ordered by SortOrder.</summary>
    Task<IEnumerable<MenuGroupLookup>> GetMenuGroupsAsync();
}
