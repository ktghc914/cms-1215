using System.Collections.Concurrent;
using System.Data;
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
}
