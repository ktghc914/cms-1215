namespace CMS.API.Repositories;

public interface ISysConfigRepository
{
    /// <summary>
    /// The <c>defaultPassword</c> property of SysConfig 'appConfig', or null if missing / not JSON.
    /// Only that property is read; the rest of configValue never leaves the database.
    /// </summary>
    Task<string?> GetDefaultPasswordAsync();
}
