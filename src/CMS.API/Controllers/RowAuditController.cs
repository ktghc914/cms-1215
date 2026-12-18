using System.ComponentModel.DataAnnotations;
using CMS.API.Models;
using CMS.API.Repositories;
using CMS.API.Security;
using Microsoft.AspNetCore.Mvc;

namespace CMS.API.Controllers;

/// <summary>Read-only access to dbo.RowAudit (rows are written by <c>RowAuditWriter</c>).</summary>
[ApiController]
[Route("api/rowaudit")]
public class RowAuditController(IRowAuditRepository repository) : ControllerBase
{
    /// <summary>
    /// The audit trail of one record, newest first, e.g. <c>GET /api/rowaudit?tableName=Course&amp;pkid=123</c>.
    /// <paramref name="pkid"/> is the entity's pkid as the writer logged it (the identity <c>pkid</c> column,
    /// also for tables keyed on another column such as AppRole / AppUser).
    /// </summary>
    [HttpGet]
    public async Task<ActionResult<IEnumerable<RowAuditEntry>>> GetByRecord(
        [FromQuery, Required, StringLength(RowAudit.TableNameMax)] string tableName,
        [FromQuery, Required] int pkid)
    {
        // audit S-02: a record's history is as visible as the record itself (table name = its menu item id).
        // Admin sees all; anyone else only the tables whose menu item they are granted (unknown tables: nobody).
        if (!await RequireMenuItemAttribute.IsAllowedAsync(HttpContext, tableName.Trim()))
        {
            RequireMenuItemAttribute.LogDenied(HttpContext, tableName.Trim());
            return RequireMenuItemAttribute.Forbidden();
        }
        return Ok(await repository.GetByRecordAsync(tableName.Trim(), pkid));
    }
}
