using CMS.API.Models;
using CMS.API.Repositories;
using CMS.API.Security;
using Microsoft.AspNetCore.Mvc;

namespace CMS.API.Controllers;

[ApiController]
[RequireMenuItem("PublishStatus")] // audit S-02: menu grants are enforced on the server too
[Route("api/publishStatuses")]
public class PublishStatusesController(IPublishStatusRepository repository) : ControllerBase
{
    /// <summary>All publish statuses.</summary>
    [HttpGet]
    public async Task<ActionResult<IEnumerable<PublishStatus>>> GetAll() =>
        Ok(await repository.GetAllAsync());

    /// <summary>Filtered search.</summary>
    [HttpPost("query")]
    public async Task<ActionResult<IEnumerable<PublishStatus>>> Query([FromBody] PublishStatusQuery query) =>
        Ok(await repository.QueryAsync(query));

    /// <summary>Single status by pkid (tinyint PK).</summary>
    [HttpGet("{id:int}")]
    public async Task<ActionResult<PublishStatus>> GetById(int id)
    {
        if (id is < 0 or > byte.MaxValue) return NotFound();
        var status = await repository.GetByIdAsync((byte)id);
        return status is null ? NotFound() : Ok(status);
    }

    [HttpPost]
    public async Task<ActionResult<PublishStatus>> Create([FromBody] PublishStatusRequest request)
    {
        if (await repository.ExistsAsync(request.Pkid))
            return Conflict(new ProblemDetails { Title = $"主代碼 {request.Pkid} 已存在。" });

        var created = await repository.CreateAsync(request);
        return CreatedAtAction(nameof(GetById), new { id = created.Pkid }, created);
    }

    /// <summary>Update; the key (pkid) comes from the body.</summary>
    [HttpPut]
    public async Task<IActionResult> Update([FromBody] PublishStatusRequest request) =>
        await repository.UpdateAsync(request) ? NoContent() : NotFound();

    /// <summary>Delete; 409 while Course or Promotion2 rows still reference the status.</summary>
    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        if (id is < 0 or > byte.MaxValue) return NotFound();
        var status = await repository.GetByIdAsync((byte)id);
        if (status is null) return NotFound();
        if (status.CourseCount + status.Promotion2Count > 0)
            return Conflict(new ProblemDetails
            {
                Title = $"主代碼 {id} 使用中（課程 {status.CourseCount} 筆、促銷活動 {status.Promotion2Count} 筆），無法刪除。",
            });

        return await repository.DeleteAsync((byte)id) ? NoContent() : NotFound();
    }
}
