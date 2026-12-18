using CMS.API.Models;
using CMS.API.Repositories;
using CMS.API.Security;
using Microsoft.AspNetCore.Mvc;

namespace CMS.API.Controllers;

[ApiController]
[RequireMenuItem("FeaturedPromoItem")] // audit S-02: menu grants are enforced on the server too
[Route("api/featuredPromoItems")]
public class FeaturedPromoItemsController(IFeaturedPromoItemRepository repository) : ControllerBase
{
    // No unfiltered GET: the table holds tens of thousands of rows; the UI always asks for one week.

    /// <summary>One Monday–Sunday week (WeekOf, required), optionally one TrainingCenter.</summary>
    [HttpPost("query")]
    public async Task<ActionResult<IEnumerable<FeaturedPromoItem>>> Query([FromBody] FeaturedPromoItemQuery query) =>
        Ok(await repository.QueryAsync(query));

    [HttpGet("{id:int}")]
    public async Task<ActionResult<FeaturedPromoItem>> GetById(int id)
    {
        var item = await repository.GetByIdAsync(id);
        return item is null ? NotFound() : Ok(item);
    }

    /// <summary>Create; pkid is IDENTITY. 409 when the (day, center, slot) is taken.</summary>
    [HttpPost]
    public async Task<ActionResult<FeaturedPromoItem>> Create([FromBody] FeaturedPromoItemRequest request)
    {
        Normalize(request);
        if (await ValidateAsync(request) is { } problem) return problem;

        var created = await repository.CreateAsync(request);
        return CreatedAtAction(nameof(GetById), new { id = created.Pkid }, created);
    }

    /// <summary>Update; the key (pkid) comes from the body. 409 when moved onto a taken (day, center, slot).</summary>
    [HttpPut]
    public async Task<IActionResult> Update([FromBody] FeaturedPromoItemRequest request)
    {
        Normalize(request);
        if (await repository.GetByIdAsync(request.Pkid ?? 0) is null) return NotFound();
        if (await ValidateAsync(request) is { } problem) return problem;

        return await repository.UpdateAsync(request) ? NoContent() : NotFound();
    }

    /// <summary>
    /// Moves the item to another slot (1–3) on the same day and center; the item already in that slot,
    /// if any, takes the old slot (the UI's + / − buttons).
    /// </summary>
    [HttpPut("{id:int}/slot")]
    public async Task<IActionResult> MoveSlot(int id, [FromBody] FeaturedPromoItemSlotRequest request)
    {
        var item = await repository.GetByIdAsync(id);
        if (item is null) return NotFound();
        if (item.Slot == request.Slot) return NoContent();

        return await repository.MoveToSlotAsync(id, request.Slot) ? NoContent() : NotFound();
    }

    /// <summary>Delete; nothing references FeaturedPromoItem.</summary>
    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id) =>
        await repository.DeleteAsync(id) ? NoContent() : NotFound();

    private async Task<ActionResult?> ValidateAsync(FeaturedPromoItemRequest request)
    {
        if (!await repository.TrainingCenterExistsAsync(request.TrainingCenterPkid))
            return BadRequest(new ProblemDetails { Title = $"上課地點 {request.TrainingCenterPkid} 不存在。" });
        if (!await repository.PromotionExistsAsync(request.PromotionPkid))
            return BadRequest(new ProblemDetails { Title = $"促銷活動 {request.PromotionPkid} 不存在，請重新選擇促銷代碼。" });

        var occupant = await repository.GetBySlotAsync(
            request.ScheduleOn!.Value, request.TrainingCenterPkid, request.Slot);
        if (occupant is not null && occupant.Pkid != (request.Pkid ?? 0))
            return Conflict(new ProblemDetails
            {
                Title = $"{request.ScheduleOn:yyyy-MM-dd} 第 {request.Slot} 欄已有資料（{occupant.Promotion?.PromoCode}）。",
            });
        return null;
    }

    private static void Normalize(FeaturedPromoItemRequest request)
    {
        request.Topic = request.Topic.Trim();
        request.Description = request.Description.Trim();
    }
}
