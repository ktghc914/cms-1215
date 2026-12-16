using CMS.API.Models;
using CMS.API.Repositories;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace CMS.API.Controllers;

[ApiController]
[Route("api/lookups")]
public class LookupsController(ILookupRepository repository) : ControllerBase
{
    /// <summary>Slim AppUser list for FK / n-n pickers.</summary>
    [HttpGet("appUsers")]
    public async Task<ActionResult<IEnumerable<AppUserLookup>>> GetAppUsers() =>
        Ok(await repository.GetAppUsersAsync());

    /// <summary>Slim AppRole list for the AppUser n-n picker.</summary>
    [HttpGet("appRoles")]
    public async Task<ActionResult<IEnumerable<AppRoleLookup>>> GetAppRoles() =>
        Ok(await repository.GetAppRolesAsync());

    /// <summary>Slim PublishStatus list for FK dropdowns (Course, Promotion2).</summary>
    [HttpGet("publishStatuses")]
    public async Task<ActionResult<IEnumerable<PublishStatusLookup>>> GetPublishStatuses() =>
        Ok(await repository.GetPublishStatusesAsync());

    /// <summary>Slim Partner list for FK dropdowns (Course, Certification, PartnerCourseGroup, Promotion2).</summary>
    [HttpGet("partners")]
    public async Task<ActionResult<IEnumerable<PartnerLookup>>> GetPartners() =>
        Ok(await repository.GetPartnersAsync());

    /// <summary>Slim CourseGroup list for FK dropdowns (Course, PartnerCourseGroup).</summary>
    [HttpGet("courseGroups")]
    public async Task<ActionResult<IEnumerable<CourseGroupLookup>>> GetCourseGroups() =>
        Ok(await repository.GetCourseGroupsAsync());

    /// <summary>Slim Certification list for the Course n-n picker; Title is nchar, RTRIM'd.</summary>
    [HttpGet("certifications")]
    public async Task<ActionResult<IEnumerable<CertificationLookup>>> GetCertifications() =>
        Ok(await repository.GetCertificationsAsync());

    /// <summary>Slim JobCategory list for the Course n-n picker.</summary>
    [HttpGet("jobCategories")]
    public async Task<ActionResult<IEnumerable<JobCategoryLookup>>> GetJobCategories() =>
        Ok(await repository.GetJobCategoriesAsync());

    /// <summary>Slim TrainingCenter list for the FeaturedPromoItem tabs, ordered by DisplayOrder.</summary>
    [HttpGet("trainingCenters")]
    public async Task<ActionResult<IEnumerable<TrainingCenterLookup>>> GetTrainingCenters() =>
        Ok(await repository.GetTrainingCentersAsync());

    /// <summary>Most PromoCodes one search returns.</summary>
    public const int PromotionSearchLimit = 20;

    /// <summary>
    /// PromoCode search for the FeaturedPromoItem form. Promotion2 has 1000+ rows, so it is searched, not listed:
    /// up to <see cref="PromotionSearchLimit"/> codes containing the keyword, exact match first, then newest.
    /// </summary>
    [HttpGet("promotions")]
    public async Task<ActionResult<IEnumerable<PromotionLookup>>> SearchPromotions([FromQuery] string? keyword)
    {
        if (string.IsNullOrWhiteSpace(keyword)) return Ok(Array.Empty<PromotionLookup>());
        return Ok(await repository.SearchPromotionsAsync(keyword.Trim(), PromotionSearchLimit));
    }

    /// <summary>Resolves a typed PromoCode (exact; it is unique) to its Promotion2 row; 404 when unknown.</summary>
    [HttpGet("promotions/byCode")]
    public async Task<ActionResult<PromotionLookup>> GetPromotionByCode([FromQuery] string? code)
    {
        if (string.IsNullOrWhiteSpace(code)) return NotFound();
        var promotion = await repository.GetPromotionByCodeAsync(code.Trim());
        return promotion is null ? NotFound() : Ok(promotion);
    }

    /// <summary>Slim MenuGroup list for the MenuItem group filter / select, ordered by SortOrder.</summary>
    [Authorize(Roles = AuthController.AdminRole)] // every MenuGroup endpoint is Admin-only
    [HttpGet("menuGroups")]
    public async Task<ActionResult<IEnumerable<MenuGroupLookup>>> GetMenuGroups() =>
        Ok(await repository.GetMenuGroupsAsync());
}
