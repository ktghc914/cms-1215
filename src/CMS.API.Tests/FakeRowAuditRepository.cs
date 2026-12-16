using System.Collections.Concurrent;
using System.Data;
using System.Globalization;
using CMS.API.Models;
using CMS.API.Repositories;

namespace CMS.API.Tests;

/// <summary>Captures RowAudit rows in memory instead of writing them to the database.</summary>
public class FakeRowAuditRepository : IRowAuditRepository
{
    public ConcurrentQueue<RowAudit> Rows { get; } = new();

    public Task InsertAsync(RowAudit entry, IDbTransaction? transaction = null)
    {
        Rows.Enqueue(entry);
        return Task.CompletedTask;
    }

    /// <summary>Same filter and order as the SQL: DateTime desc, later-inserted first on ties.</summary>
    public Task<IEnumerable<RowAuditEntry>> GetByRecordAsync(string tableName, int pkid)
    {
        var key = pkid.ToString(CultureInfo.InvariantCulture);
        var rows = Rows
            .Select((r, i) => (Row: r, Index: i))
            .Where(x => string.Equals(x.Row.TableName, tableName, StringComparison.OrdinalIgnoreCase)
                        && x.Row.PrimaryKeyValues == key)
            .OrderByDescending(x => x.Row.DateTime)
            .ThenByDescending(x => x.Index)
            .Select(x => new RowAuditEntry
            {
                DateTime = x.Row.DateTime,
                UserName = x.Row.UserName,
                ActionType = x.Row.ActionType,
                ActionDesc = x.Row.ActionDesc,
            })
            .ToList();
        return Task.FromResult<IEnumerable<RowAuditEntry>>(rows);
    }
}
