using System.Data;
using CMS.API.Models;

namespace CMS.API.Repositories;

public interface IRowAuditRepository
{
    /// <summary>
    /// Inserts one RowAudit row. Pass the caller's <paramref name="transaction"/> to commit / roll back
    /// together with the business change; without it the row is written on its own connection.
    /// </summary>
    Task InsertAsync(RowAudit entry, IDbTransaction? transaction = null);

    /// <summary>
    /// The audit trail of one record: rows of <paramref name="tableName"/> whose PrimaryKeyValues is
    /// <paramref name="pkid"/>, newest first.
    /// </summary>
    Task<IEnumerable<RowAuditEntry>> GetByRecordAsync(string tableName, int pkid);
}
