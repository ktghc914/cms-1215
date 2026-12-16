using System.Collections.Concurrent;
using System.Data;
using System.Reflection;
using CMS.API.Models;
using CMS.API.Repositories;
using CMS.API.Security;

namespace CMS.API.Auditing;

/// <summary>Writes one dbo.RowAudit row per Insert / Update / Delete of any business entity.</summary>
public interface IRowAuditWriter
{
    Task LogInsertAsync<T>(string tableName, T entity, IDbTransaction? transaction = null) where T : class;

    /// <summary>Writes nothing when no compared property changed.</summary>
    Task LogUpdateAsync<T>(string tableName, T before, T after, IDbTransaction? transaction = null) where T : class;

    Task LogDeleteAsync<T>(string tableName, T entity, IDbTransaction? transaction = null) where T : class;

    /// <summary>
    /// Logs one Update against the parent row <paramref name="tableName"/> / <paramref name="pkid"/> for a junction
    /// (n-n) change, e.g. an AppRole's MenuItemRole grants. ActionDesc =
    /// <c>"{junctionName} added: A,B; removed: C"</c> (ids sorted, empty parts left out).
    /// Writes nothing when both sets are empty.
    /// </summary>
    Task LogJunctionUpdateAsync(string tableName, int pkid, string junctionName,
        IEnumerable<string> added, IEnumerable<string> removed, IDbTransaction? transaction = null);
}

/// <summary>
/// Generic, reflection-based <see cref="IRowAuditWriter"/>.
/// <list type="bullet">
/// <item>UserName = the JWT <c>name</c> claim of the current request, or <c>"system"</c> when nobody is signed in.</item>
/// <item>PrimaryKeyValues = the entity's <c>Pkid</c> property (case-insensitive).</item>
/// <item>Insert / Delete ActionDesc = the first <see cref="string"/> property, in declaration order (base class first).</item>
/// <item>Update ActionDesc = comma-separated names of the changed scalar properties (see <see cref="ChangedPropertyNames"/>).</item>
/// </list>
/// </summary>
public class RowAuditWriter(
    IRowAuditRepository repository,
    IHttpContextAccessor httpContextAccessor,
    TimeProvider timeProvider) : IRowAuditWriter
{
    public const string SystemUserName = "system";
    public const string PkidPropertyName = "Pkid";

    public const string Insert = "Insert";
    public const string Update = "Update";
    public const string Delete = "Delete";

    private static readonly ConcurrentDictionary<Type, PropertyInfo[]> PropertyCache = new();

    public Task LogInsertAsync<T>(string tableName, T entity, IDbTransaction? transaction = null) where T : class =>
        WriteAsync(tableName, entity, Insert, FirstStringValue(entity), transaction);

    public Task LogDeleteAsync<T>(string tableName, T entity, IDbTransaction? transaction = null) where T : class =>
        WriteAsync(tableName, entity, Delete, FirstStringValue(entity), transaction);

    public Task LogUpdateAsync<T>(string tableName, T before, T after, IDbTransaction? transaction = null) where T : class
    {
        var changed = ChangedPropertyNames(before, after);
        return changed.Length == 0
            ? Task.CompletedTask
            : WriteAsync(tableName, after, Update, changed, transaction);
    }

    public Task LogJunctionUpdateAsync(string tableName, int pkid, string junctionName,
        IEnumerable<string> added, IEnumerable<string> removed, IDbTransaction? transaction = null)
    {
        static string Join(IEnumerable<string> ids) =>
            string.Join(",", ids.Distinct(StringComparer.Ordinal).Order(StringComparer.Ordinal));

        var parts = new List<string>();
        var addedIds = Join(added);
        var removedIds = Join(removed);
        if (addedIds.Length > 0) parts.Add($"added: {addedIds}");
        if (removedIds.Length > 0) parts.Add($"removed: {removedIds}");
        if (parts.Count == 0) return Task.CompletedTask;

        var key = pkid.ToString(System.Globalization.CultureInfo.InvariantCulture);
        return WriteAsync(tableName, key, Update, $"{junctionName} {string.Join("; ", parts)}", transaction);
    }

    // ---------------------------------------------------------------- reflection helpers (public for tests)

    /// <summary>The entity's Pkid value as a string.</summary>
    /// <exception cref="InvalidOperationException">The type has no readable Pkid property.</exception>
    public static string PrimaryKeyValue(object entity)
    {
        var prop = Properties(entity.GetType())
            .FirstOrDefault(p => string.Equals(p.Name, PkidPropertyName, StringComparison.OrdinalIgnoreCase))
            ?? throw new InvalidOperationException(
                $"{entity.GetType().Name} has no '{PkidPropertyName}' property, so it cannot be row-audited.");
        return Convert.ToString(prop.GetValue(entity), System.Globalization.CultureInfo.InvariantCulture) ?? string.Empty;
    }

    /// <summary>Value of the first <see cref="string"/> property in declaration order (null if none / null value).</summary>
    public static string? FirstStringValue(object entity) =>
        Properties(entity.GetType()).FirstOrDefault(p => p.PropertyType == typeof(string))?.GetValue(entity) as string;

    /// <summary>
    /// Comma-separated names (declaration order, no spaces) of the properties whose value differs between
    /// <paramref name="before"/> and <paramref name="after"/>; empty when nothing changed.
    /// Only settable scalar properties are compared (primitives, enums, string, decimal, dates / times, Guid and
    /// their nullables): computed get-only values, FK nav objects and n-n lists are skipped.
    /// </summary>
    public static string ChangedPropertyNames<T>(T before, T after) where T : class
    {
        ArgumentNullException.ThrowIfNull(before);
        ArgumentNullException.ThrowIfNull(after);

        var names = Properties(typeof(T))
            .Where(p => p.CanWrite && IsScalar(p.PropertyType))
            .Where(p => !Equals(p.GetValue(before), p.GetValue(after)))
            .Select(p => p.Name);
        return string.Join(",", names);
    }

    /// <summary>Cuts <paramref name="value"/> to at most <paramref name="max"/> characters.</summary>
    public static string? Truncate(string? value, int max) =>
        value is null || value.Length <= max ? value : value[..max];

    // ---------------------------------------------------------------- internals

    private Task WriteAsync(string tableName, object entity, string actionType, string? actionDesc,
        IDbTransaction? transaction)
    {
        ArgumentNullException.ThrowIfNull(entity);
        return WriteAsync(tableName, PrimaryKeyValue(entity), actionType, actionDesc, transaction);
    }

    private async Task WriteAsync(string tableName, string primaryKeyValue, string actionType, string? actionDesc,
        IDbTransaction? transaction)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(tableName);

        var entry = new RowAudit
        {
            TableName = Truncate(tableName, RowAudit.TableNameMax)!,
            UserName = Truncate(CurrentUserName(), RowAudit.UserNameMax)!,
            PrimaryKeyValues = Truncate(primaryKeyValue, RowAudit.PrimaryKeyValuesMax)!,
            ActionType = actionType,
            ActionDesc = Truncate(actionDesc, RowAudit.ActionDescMax),
            DateTime = timeProvider.GetLocalNow().DateTime,
        };
        await repository.InsertAsync(entry, transaction);
    }

    private string CurrentUserName()
    {
        var user = httpContextAccessor.HttpContext?.User;
        if (user?.Identity?.IsAuthenticated != true) return SystemUserName;

        var name = user.FindFirst(JwtTokenService.UserNameClaim)?.Value;
        return string.IsNullOrWhiteSpace(name) ? SystemUserName : name;
    }

    /// <summary>Public readable non-indexer properties, base class first, each class in declaration order.</summary>
    private static PropertyInfo[] Properties(Type type) => PropertyCache.GetOrAdd(type, t =>
    {
        var chain = new Stack<Type>();
        for (var c = t; c is not null && c != typeof(object); c = c.BaseType) chain.Push(c);

        return chain
            .SelectMany(c => c
                .GetProperties(BindingFlags.Public | BindingFlags.Instance | BindingFlags.DeclaredOnly)
                .Where(p => p.CanRead && p.GetIndexParameters().Length == 0)
                .OrderBy(p => p.MetadataToken))
            .ToArray();
    });

    private static bool IsScalar(Type type)
    {
        var t = Nullable.GetUnderlyingType(type) ?? type;
        return t.IsPrimitive || t.IsEnum || t == typeof(string) || t == typeof(decimal)
            || t == typeof(DateTime) || t == typeof(DateTimeOffset) || t == typeof(DateOnly)
            || t == typeof(TimeOnly) || t == typeof(TimeSpan) || t == typeof(Guid);
    }
}
