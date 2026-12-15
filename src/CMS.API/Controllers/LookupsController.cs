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

    /// <summary>Slim PublishStatus list for FK dropdowns (Course, Promotion2).</summary>
    [HttpGet("publishStatuses")]
    public async Task<ActionResult<IEnumerable<PublishStatusLookup>>> GetPublishStatuses() =>
        Ok(await repository.GetPublishStatusesAsync());
}
