using CMS.API.Menus;
using CMS.API.Models;
using CMS.API.Repositories;
using CMS.API.Security;
using Microsoft.AspNetCore.Mvc;

namespace CMS.API.Controllers;

/// <summary>The signed-in user's own menu (any role; the global JWT requirement still applies).</summary>
[ApiController]
[Route("api/menu")]
public class MenuController(IMenuRepository repository) : ControllerBase
{
    /// <summary>The caller's sidebar tree, filtered on the server by the token's <c>role</c> claims.</summary>
    [HttpGet("mine")]
    public async Task<ActionResult<IEnumerable<MyMenuGroup>>> GetMine()
    {
        var roles = User.FindAll(JwtTokenService.RoleClaim).Select(c => c.Value).ToList();
        return Ok(MenuVisibility.For(await repository.GetSourceAsync(), roles));
    }
}
