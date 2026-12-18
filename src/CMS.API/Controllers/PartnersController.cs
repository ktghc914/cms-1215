using CMS.API.Models;
using CMS.API.Repositories;
using CMS.API.Security;
using Microsoft.AspNetCore.Mvc;

namespace CMS.API.Controllers;

[ApiController]
[RequireMenuItem("Partner")] // audit S-02: menu grants are enforced on the server too
[Route("api/partners")]
public class PartnersController(IPartnerRepository repository) : ControllerBase
{
    /// <summary>All partners, ordered by DisplayOrder then pkid.</summary>
    [HttpGet]
    public async Task<ActionResult<IEnumerable<Partner>>> GetAll() =>
        Ok(await repository.GetAllAsync());

    /// <summary>Filtered search.</summary>
    [HttpPost("query")]
    public async Task<ActionResult<IEnumerable<Partner>>> Query([FromBody] PartnerQuery query) =>
        Ok(await repository.QueryAsync(query));

    /// <summary>Single partner by pkid (smallint PK).</summary>
    [HttpGet("{id:int}")]
    public async Task<ActionResult<Partner>> GetById(int id)
    {
        if (id is < short.MinValue or > short.MaxValue) return NotFound();
        var partner = await repository.GetByIdAsync((short)id);
        return partner is null ? NotFound() : Ok(partner);
    }

    /// <summary>Create; pkid is IDENTITY so any value in the body is ignored.</summary>
    [HttpPost]
    public async Task<ActionResult<Partner>> Create([FromBody] PartnerRequest request)
    {
        var created = await repository.CreateAsync(Normalize(request));
        return CreatedAtAction(nameof(GetById), new { id = created.Pkid }, created);
    }

    /// <summary>Update; the key (pkid) comes from the body.</summary>
    [HttpPut]
    public async Task<IActionResult> Update([FromBody] PartnerRequest request) =>
        await repository.UpdateAsync(Normalize(request)) ? NoContent() : NotFound();

    /// <summary>Delete; 409 while Course / Certification / PartnerCourseGroup / Promotion2 rows reference it.</summary>
    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        if (id is < short.MinValue or > short.MaxValue) return NotFound();
        var partner = await repository.GetByIdAsync((short)id);
        if (partner is null) return NotFound();
        if (partner.InUseCount > 0)
            return Conflict(new ProblemDetails
            {
                Title = $"主代碼 {id} 使用中（課程 {partner.CourseCount} 筆、認證 {partner.CertificationCount} 筆、" +
                        $"課程群組 {partner.PartnerCourseGroupCount} 筆、促銷活動 {partner.Promotion2Count} 筆），無法刪除。",
            });

        return await repository.DeleteAsync((short)id) ? NoContent() : NotFound();
    }

    /// <summary>Blank optional ImageFilename is stored as NULL.</summary>
    private static PartnerRequest Normalize(PartnerRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.ImageFilename)) request.ImageFilename = null;
        return request;
    }
}
