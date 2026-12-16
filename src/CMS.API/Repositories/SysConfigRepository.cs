using CMS.API.Data;
using Dapper;

namespace CMS.API.Repositories;

public class SysConfigRepository(IDbConnectionFactory db) : ISysConfigRepository
{
    public Task<string?> GetDefaultPasswordAsync() => GetAppConfigValueAsync("$.defaultPassword");

    public Task<string?> GetSymmetricSecurityKeyAsync() => GetAppConfigValueAsync("$.symmetricSecurityKey");

    /// <summary>
    /// One property of the appConfig JSON. Extracted in SQL so the whole configValue is never materialized here.
    /// <paramref name="path"/> is always a constant from this class, never user input.
    /// </summary>
    private async Task<string?> GetAppConfigValueAsync(string path)
    {
        using var conn = db.CreateConnection();
        return await conn.ExecuteScalarAsync<string?>("""
            SELECT CASE WHEN ISJSON(configValue) = 1 THEN JSON_VALUE(configValue, @Path) END
            FROM dbo.SysConfig
            WHERE configKey = 'appConfig'
            """, new { Path = path });
    }
}
