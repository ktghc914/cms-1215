using CMS.API.Models;
using CMS.API.Repositories;
using CMS.API.Security;
using Microsoft.AspNetCore.Mvc;

namespace CMS.API.Controllers;

[ApiController]
[RequireMenuItem("Course")] // audit S-02: menu grants are enforced on the server too
[Route("api/courses")]
public class CoursesController(ICourseRepository repository) : ControllerBase
{
    /// <summary>All courses (list columns only), DisplayOrder then newest first.</summary>
    [HttpGet]
    public async Task<ActionResult<IEnumerable<Course>>> GetAll() =>
        Ok(await repository.GetAllAsync());

    /// <summary>Filtered search (list columns only).</summary>
    [HttpPost("query")]
    public async Task<ActionResult<IEnumerable<Course>>> Query([FromBody] CourseQuery query) =>
        Ok(await repository.QueryAsync(query));

    /// <summary>Single course with long text, certifications and job categories.</summary>
    [HttpGet("{id:int}")]
    public async Task<ActionResult<Course>> GetById(int id)
    {
        var course = await repository.GetByIdAsync(id);
        return course is null ? NotFound() : Ok(course);
    }

    /// <summary>Create; pkid is IDENTITY so any value in the body is ignored.</summary>
    [HttpPost]
    public async Task<ActionResult<Course>> Create([FromBody] CourseRequest request)
    {
        var created = await repository.CreateAsync(Normalize(request));
        return CreatedAtAction(nameof(GetById), new { id = created.Pkid }, created);
    }

    /// <summary>Update; the key (pkid) comes from the body. n-n lists are replaced.</summary>
    [HttpPut]
    public async Task<IActionResult> Update([FromBody] CourseRequest request) =>
        await repository.UpdateAsync(Normalize(request)) ? NoContent() : NotFound();

    /// <summary>Delete; 409 while CourseFAQ / CourseRelatedLink / HotCourse rows reference it.</summary>
    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var course = await repository.GetByIdAsync(id);
        if (course is null) return NotFound();
        if (course.InUseCount > 0)
            return Conflict(new ProblemDetails
            {
                Title = $"主代碼 {id} 使用中（課程問答 {course.FaqCount} 筆、相關連結 {course.RelatedLinkCount} 筆、" +
                        $"熱門課程 {course.HotCourseCount} 筆），無法刪除。",
            });

        return await repository.DeleteAsync(id) ? NoContent() : NotFound();
    }

    /// <summary>Required text is stored trimmed; blank optional text becomes null.</summary>
    private static CourseRequest Normalize(CourseRequest r)
    {
        r.DisplayOrder ??= 0;   // omitted = 0 / false, as before they were nullable (S6964)
        r.CanRepeat ??= false;
        r.Title = r.Title.Trim();
        r.CourseId = r.CourseId.Trim();
        r.ProdCourseId = r.ProdCourseId.Trim();
        r.FriendlyUrl = r.FriendlyUrl.Trim();
        r.OfficialTitle = Blank(r.OfficialTitle);
        r.Material = Blank(r.Material);
        r.Objective = Blank(r.Objective);
        r.Target = Blank(r.Target);
        r.Prerequisites = Blank(r.Prerequisites);
        r.Outline = Blank(r.Outline);
        r.TowardCertOrExam = Blank(r.TowardCertOrExam);
        r.Note = Blank(r.Note);
        r.OtherInfo = Blank(r.OtherInfo);
        r.CertificationPkids = r.CertificationPkids.Distinct().ToList();
        r.JobCategoryPkids = r.JobCategoryPkids.Distinct().ToList();
        return r;
    }

    /// <summary>Single-line fields are trimmed; long text keeps inner formatting but loses outer whitespace.</summary>
    private static string? Blank(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
