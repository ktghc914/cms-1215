using CMS.API.Models;
using CMS.API.Repositories;
using CMS.API.Security;
using Microsoft.AspNetCore.Mvc;

namespace CMS.API.Controllers;

[ApiController]
[RequireMenuItem("CourseGroup")] // audit S-02: menu grants are enforced on the server too
[Route("api/courseGroups")]
public class CourseGroupsController(ICourseGroupRepository repository) : ControllerBase
{
    /// <summary>All course groups, newest (highest pkid) first.</summary>
    [HttpGet]
    public async Task<ActionResult<IEnumerable<CourseGroup>>> GetAll() =>
        Ok(await repository.GetAllAsync());

    /// <summary>Filtered search.</summary>
    [HttpPost("query")]
    public async Task<ActionResult<IEnumerable<CourseGroup>>> Query([FromBody] CourseGroupQuery query) =>
        Ok(await repository.QueryAsync(query));

    /// <summary>Single course group by pkid (smallint PK).</summary>
    [HttpGet("{id:int}")]
    public async Task<ActionResult<CourseGroup>> GetById(int id)
    {
        if (id is < short.MinValue or > short.MaxValue) return NotFound();
        var group = await repository.GetByIdAsync((short)id);
        return group is null ? NotFound() : Ok(group);
    }

    /// <summary>Create; pkid is IDENTITY so any value in the body is ignored.</summary>
    [HttpPost]
    public async Task<ActionResult<CourseGroup>> Create([FromBody] CourseGroupRequest request)
    {
        var created = await repository.CreateAsync(Normalize(request));
        return CreatedAtAction(nameof(GetById), new { id = created.Pkid }, created);
    }

    /// <summary>Update; the key (pkid) comes from the body.</summary>
    [HttpPut]
    public async Task<IActionResult> Update([FromBody] CourseGroupRequest request) =>
        await repository.UpdateAsync(Normalize(request)) ? NoContent() : NotFound();

    /// <summary>Delete; 409 while Course / PartnerCourseGroup rows reference it.</summary>
    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        if (id is < short.MinValue or > short.MaxValue) return NotFound();
        var group = await repository.GetByIdAsync((short)id);
        if (group is null) return NotFound();
        if (group.InUseCount > 0)
            return Conflict(new ProblemDetails
            {
                Title = $"主代碼 {id} 使用中（課程 {group.CourseCount} 筆、" +
                        $"廠商課程群組 {group.PartnerCourseGroupCount} 筆），無法刪除。",
            });

        return await repository.DeleteAsync((short)id) ? NoContent() : NotFound();
    }

    /// <summary>Description is stored trimmed.</summary>
    private static CourseGroupRequest Normalize(CourseGroupRequest request)
    {
        request.Description = request.Description.Trim();
        return request;
    }
}
