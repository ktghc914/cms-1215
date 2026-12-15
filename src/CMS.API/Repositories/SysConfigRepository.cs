using CMS.API.Data;
using Dapper;

namespace CMS.API.Repositories;

public class SysConfigRepository(IDbConnectionFactory db) : ISysConfigRepository
{
    public async Task<string?> GetDefaultPasswordAsync()
    {
        using var conn = db.CreateConnection();
        // Extract the one property in SQL so configValue (which also holds secrets) is never materialized here.
        return await conn.ExecuteScalarAsync<string?>("""
            SELECT CASE WHEN ISJSON(configValue) = 1 THEN JSON_VALUE(configValue, '$.defaultPassword') END
            FROM dbo.SysConfig
            WHERE configKey = 'appConfig'
            """);
    }
}
