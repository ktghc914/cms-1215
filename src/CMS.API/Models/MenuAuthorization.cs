using System.ComponentModel.DataAnnotations;

namespace CMS.API.Models;

/// <summary>
/// One role's menu authorization: the full menu tree (inactive groups / items included, flagged) plus the ids of
/// the MenuItem rows granted to the role (dbo.MenuItemRole).
/// </summary>
public class MenuAuthorization
{
    public string RoleId { get; set; } = "";
    public List<MenuAuthorizationGroup> Groups { get; set; } = [];

    /// <summary>Granted MenuItemIds, ordinal order.</summary>
    public List<string> MenuItemIds { get; set; } = [];

    /// <summary>
    /// Maps requested ids (trimmed, blanks skipped) to the ids stored in this tree, matching case-insensitively like
    /// SQL Server; each stored id appears once. <paramref name="unknown"/> gets the requested ids that aren't in the tree.
    /// </summary>
    public List<string> ResolveItemIds(IEnumerable<string?> requested, out List<string> unknown)
    {
        var known = Groups.SelectMany(g => g.Items).Select(i => i.MenuItemId)
            .ToDictionary(id => id, StringComparer.OrdinalIgnoreCase);
        var ids = requested.Where(id => !string.IsNullOrWhiteSpace(id)).Select(id => id!.Trim()).ToList();

        unknown = ids.Where(id => !known.ContainsKey(id)).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        return ids.Where(known.ContainsKey).Select(id => known[id]).Distinct(StringComparer.Ordinal).ToList();
    }
}

/// <summary>A menu group in the authorization tree, items ordered by SortOrder then MenuItemId.</summary>
public class MenuAuthorizationGroup : MenuSourceGroup
{
    public List<MenuItemSummary> Items { get; set; } = [];
}

/// <summary>PUT body: the role's complete new set of granted MenuItemIds.</summary>
public class MenuAuthorizationRequest
{
    [Required]
    public List<string> MenuItemIds { get; set; } = [];
}
