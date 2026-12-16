using Microsoft.Data.SqlClient;

namespace CMS.API.Repositories;

/// <summary>
/// How a write ended when the database itself may refuse it. Controllers pre-check (friendly counts and messages),
/// but a concurrent change can slip in between the check and the write; the unique index / FK then refuses it and
/// the repository reports that here, so the controller still answers 409 instead of a 500.
/// </summary>
public enum WriteStatus
{
    Done,
    NotFound,
    /// <summary>The primary key is taken (PK violation).</summary>
    DuplicateKey,
    /// <summary>MenuItem only: another item uses the route (UX_MenuItem_Route).</summary>
    DuplicateRoute,
    /// <summary>Delete refused: a row still references this one (FK violation).</summary>
    InUse,
}

/// <summary>The only SqlExceptions a repository catches; anything else goes to the global 500 handler.</summary>
public static class SqlErrors
{
    /// <summary>2601 = unique index, 2627 = unique / primary key constraint.</summary>
    public static bool IsUniqueViolation(SqlException ex) => ex.Number is 2601 or 2627;

    /// <summary>547 = constraint conflict; on a DELETE that is a referencing FK.</summary>
    public static bool IsConstraintViolation(SqlException ex) => ex.Number == 547;
}
