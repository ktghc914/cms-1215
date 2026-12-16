using System.Data;
using CMS.API.Data;
using CMS.API.Models;
using Dapper;

namespace CMS.API.Repositories;

public class RowAuditRepository(IDbConnectionFactory db) : IRowAuditRepository
{
    // The writer already truncates by characters; the CASTs also cap the varchar columns by bytes
    // (a CJK character is 2 bytes in the database code page), so an audit row never fails on length.
    private const string InsertSql = """
        INSERT INTO dbo.RowAudit (TableName, UserName, PrimaryKeyValues, ActionType, ActionDesc, [DateTime])
        VALUES (CAST(@TableName AS varchar(50)), @UserName, @PrimaryKeyValues, @ActionType,
                CAST(@ActionDesc AS varchar(1000)), @DateTime)
        """;

    public async Task InsertAsync(RowAudit entry, IDbTransaction? transaction = null)
    {
        if (transaction?.Connection is { } txConn)
        {
            await txConn.ExecuteAsync(InsertSql, entry, transaction);
            return;
        }

        using var conn = db.CreateConnection();
        await conn.ExecuteAsync(InsertSql, entry);
    }
}
