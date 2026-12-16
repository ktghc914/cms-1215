using CMS.API.Models;

namespace CMS.API.Repositories;

public interface IMenuRepository
{
    /// <summary>All groups, items (active or not) and grants, unfiltered. Filtering is <c>MenuVisibility</c>'s job.</summary>
    Task<MenuSource> GetSourceAsync();
}
