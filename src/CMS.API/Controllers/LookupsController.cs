using CMS.API.Models;
using CMS.API.Repositories;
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
}
