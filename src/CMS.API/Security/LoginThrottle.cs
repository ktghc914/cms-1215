using System.Collections.Concurrent;

namespace CMS.API.Security;

/// <summary>
/// Slows down password guessing (audit S-04). Failed logins are counted per account + caller address, so someone
/// guessing from elsewhere can't lock a real user out, and per caller address as a whole. Once a limit is reached
/// further attempts are refused, without looking at the password, until the lockout ends. A successful login
/// clears that account + address pair. State is in memory: it resets when the API restarts.
/// </summary>
public sealed class LoginThrottle(TimeProvider clock)
{
    public const int MaxFailuresPerAccount = 5;
    public const int MaxFailuresPerAddress = 30;
    public static readonly TimeSpan Window = TimeSpan.FromMinutes(15);
    private const int MaxEntries = 10_000;

    private readonly ConcurrentDictionary<string, Entry> _entries = new();

    private sealed class Entry
    {
        public int Failures;
        public DateTimeOffset WindowStart;
        public DateTimeOffset? LockedUntil;
    }

    /// <summary>How long the caller must wait, or null when the attempt may go ahead.</summary>
    public TimeSpan? RetryAfter(string? userId, string? address)
    {
        var now = clock.GetUtcNow();
        var wait = Remaining(AccountKey(userId, address), now);
        var addressWait = Remaining(AddressKey(address), now);
        return (wait, addressWait) switch
        {
            (null, null) => null,
            (null, var b) => b,
            (var a, null) => a,
            var (a, b) => a > b ? a : b,
        };
    }

    public void RecordFailure(string? userId, string? address)
    {
        var now = clock.GetUtcNow();
        Prune(now);
        Bump(AccountKey(userId, address), MaxFailuresPerAccount, now);
        Bump(AddressKey(address), MaxFailuresPerAddress, now);
    }

    public void RecordSuccess(string? userId, string? address) => _entries.TryRemove(AccountKey(userId, address), out _);

    private TimeSpan? Remaining(string key, DateTimeOffset now) =>
        _entries.TryGetValue(key, out var entry) && entry.LockedUntil is { } until && until > now ? until - now : null;

    private void Bump(string key, int limit, DateTimeOffset now)
    {
        var entry = _entries.GetOrAdd(key, _ => new Entry { WindowStart = now });
        lock (entry)
        {
            if (entry.LockedUntil is { } until && until <= now || now - entry.WindowStart > Window)
            {
                entry.Failures = 0;
                entry.WindowStart = now;
                entry.LockedUntil = null;
            }

            entry.Failures++;
            if (entry.Failures >= limit) entry.LockedUntil = now + Window;
        }
    }

    private void Prune(DateTimeOffset now)
    {
        if (_entries.Count < MaxEntries) return;
        foreach (var (key, entry) in _entries)
            if (now - entry.WindowStart > Window && (entry.LockedUntil is null || entry.LockedUntil <= now))
                _entries.TryRemove(key, out _);
    }

    private static string AccountKey(string? userId, string? address) =>
        $"a|{(userId ?? "").Trim().ToLowerInvariant()}|{address ?? "-"}";

    private static string AddressKey(string? address) => $"i|{address ?? "-"}";
}
