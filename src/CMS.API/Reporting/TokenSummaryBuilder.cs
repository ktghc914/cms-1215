using CMS.API.Models;

namespace CMS.API.Reporting;

/// <summary>
/// Builds the token dashboard summary from daily rows already loaded for the user filter (any date).
/// Pure and clock-free: the caller supplies the windows and today. Models and projects are grouped, compared and
/// tie-broken on <c>TrimEnd()</c> keys ignoring case, as the SQL collation does.
/// </summary>
public static class TokenSummaryBuilder
{
    private static readonly StringComparer Names = StringComparer.OrdinalIgnoreCase;

    /// <param name="userRows">Rows under the user filter only, any dates; project / model filters are applied here.</param>
    /// <param name="from">First day of the current window (inclusive).</param>
    /// <param name="to">Last day of the current window (inclusive).</param>
    public static TokenSummary Build(
        IReadOnlyList<TokenUsageDailyRow> userRows, string? project, string? model,
        DateOnly from, DateOnly to, DateOnly today)
    {
        var days = to.DayNumber - from.DayNumber + 1;
        var prevTo = from.AddDays(-1);
        var prevFrom = prevTo.AddDays(-(days - 1));

        var rows = userRows
            .Where(r => (project is null || Names.Equals(Key(r.Project), Key(project)))
                        && (model is null || Names.Equals(Key(r.Model), Key(model))))
            .ToList();

        var hasHistory = userRows.Count > 0 && userRows.Min(r => r.ReportDate) <= prevFrom;
        var curRows = rows.Where(r => r.ReportDate >= from && r.ReportDate <= to).ToList();
        var prevRows = hasHistory
            ? rows.Where(r => r.ReportDate >= prevFrom && r.ReportDate <= prevTo).ToList()
            : [];

        var current = Window(from, to, curRows, rows, withData: true);
        var previous = Window(prevFrom, prevTo, prevRows, rows, withData: hasHistory);

        return new TokenSummary
        {
            Today = today,
            Current = current,
            Previous = previous,
            HasHistory = hasHistory,
            LatestReportedDate = rows.Count == 0 ? null : rows.Max(r => r.ReportDate),
            Comparison = Compare(current, previous, hasHistory, curRows.Count, prevRows.Count),
            TopDriver = TopDriver(curRows, current),
            ByModel = Entries(curRows, prevRows, r => r.Model, hasHistory),
            ByProject = Entries(curRows, prevRows, r => r.Project, hasHistory),
        };
    }

    private static string Key(string name) => name.TrimEnd();

    /// <summary>0 when there are no rows, null when there are rows and none is priced, else the priced sum.</summary>
    private static decimal? CostOf(IReadOnlyCollection<TokenUsageDailyRow> rows)
    {
        if (rows.Count == 0) return 0m;
        var priced = rows.Where(r => r.Cost is not null).ToList();
        return priced.Count == 0 ? null : priced.Sum(r => r.Cost!.Value);
    }

    private static TokenSummaryWindow Window(
        DateOnly from, DateOnly to, List<TokenUsageDailyRow> inWindow, List<TokenUsageDailyRow> allRows, bool withData)
    {
        var window = new TokenSummaryWindow { From = from, To = to };
        if (!withData) return window;   // no usable history: bounds only, every figure stays null / empty

        window.Cost = CostOf(inWindow);
        window.NoPriceRows = inWindow.Count(r => r.Cost is null);
        window.InputTokens = inWindow.Sum(r => r.InputTokens);
        window.CacheWriteTokens = inWindow.Sum(r => r.CacheWriteTokens);
        window.CacheReadTokens = inWindow.Sum(r => r.CacheReadTokens);
        window.OutputTokens = inWindow.Sum(r => r.OutputTokens);

        var byDay = inWindow.ToLookup(r => r.ReportDate);
        for (var day = from; day <= to; day = day.AddDays(1))
        {
            var dayRows = byDay[day].ToList();
            window.Daily.Add(new TokenSummaryDay
            {
                Date = day,
                Cost = CostOf(dayRows),
                UnpricedRows = dayRows.Count(r => r.Cost is null),
            });
        }

        // Banner data: models with unpriced rows in this window; the earliest unpriced date looks at every loaded row.
        foreach (var group in inWindow.Where(r => r.Cost is null).GroupBy(r => Key(r.Model), Names))
        {
            var name = Latest(group, r => r.Model);
            if (name.Any(char.IsControl)) continue;   // never echo odd names into a banner
            window.UnpricedModels.Add(new TokenSummaryUnpricedModel
            {
                Model = name,
                EarliestDate = allRows.Where(r => r.Cost is null && Names.Equals(Key(r.Model), group.Key)).Min(r => r.ReportDate),
            });
        }
        window.UnpricedModels.Sort((a, b) => Names.Compare(a.Model, b.Model));
        return window;
    }

    private static TokenSummaryComparison Compare(
        TokenSummaryWindow current, TokenSummaryWindow previous, bool hasHistory, int curCount, int prevCount)
    {
        string reason;
        if (!hasHistory) reason = "no-history";
        else if (previous.Cost is null && prevCount > 0) reason = "previous-unknown";
        else if (current.NoPriceRows > 0 || previous.NoPriceRows > 0) reason = "partial-pricing";
        else if (curCount == 0 && previous.Cost > 0) reason = "current-empty";
        else if (previous.Cost == 0) reason = "previous-zero";
        else reason = "ok";

        var comparison = new TokenSummaryComparison { Reason = reason };
        if (reason is "ok" or "current-empty" or "previous-zero")
        {
            comparison.Delta = current.Cost - previous.Cost;
            if (reason == "ok") comparison.Percent = comparison.Delta / previous.Cost * 100m;
        }
        return comparison;
    }

    /// <summary>The model on project with the most current priced cost; omitted when the window is partly unpriced.</summary>
    private static TokenSummaryDriver? TopDriver(List<TokenUsageDailyRow> curRows, TokenSummaryWindow current)
    {
        if (current.NoPriceRows > 0 || current.Cost is not > 0) return null;

        var top = curRows
            .GroupBy(r => (Model: Key(r.Model), Project: Key(r.Project)),
                     new PairComparer())
            .Select(g => new { g.Key, Cost = g.Sum(r => r.Cost ?? 0m), Rows = g })
            .OrderByDescending(g => g.Cost)
            .ThenBy(g => g.Key.Model, Names)
            .ThenBy(g => g.Key.Project, Names)
            .First();

        return new TokenSummaryDriver
        {
            Model = Latest(top.Rows, r => r.Model),
            Project = Latest(top.Rows, r => r.Project),
            Cost = top.Cost,
            Share = current.Cost > 0 ? top.Cost / current.Cost : null,
        };
    }

    private static List<TokenSummaryEntry> Entries(
        List<TokenUsageDailyRow> curRows, List<TokenUsageDailyRow> prevRows,
        Func<TokenUsageDailyRow, string> name, bool hasHistory)
    {
        var keys = curRows.Concat(prevRows).Select(r => Key(name(r))).Distinct(Names).ToList();
        var entries = new List<TokenSummaryEntry>();
        foreach (var key in keys)
        {
            var cur = curRows.Where(r => Names.Equals(Key(name(r)), key)).ToList();
            var prev = prevRows.Where(r => Names.Equals(Key(name(r)), key)).ToList();

            var unpriced = cur.Count(r => r.Cost is null) + prev.Count(r => r.Cost is null);
            var curCost = CostOf(cur);
            var prevCost = hasHistory ? CostOf(prev) : null;
            var comparable = hasHistory && unpriced == 0;

            var entry = new TokenSummaryEntry
            {
                Name = Latest(cur.Concat(prev), name),
                Current = curCost,
                Previous = prevCost,
                UnpricedRows = unpriced,
            };
            if (comparable)
            {
                entry.Delta = curCost - prevCost;
                entry.IsNew = prevCost == 0 && curCost > 0;
                if (prevCost > 0) entry.Percent = entry.Delta / prevCost * 100m;
            }
            entries.Add(entry);
        }

        return entries
            .OrderBy(e => e.Current is null)            // unknown costs last
            .ThenByDescending(e => e.Current ?? 0m)
            .ThenBy(e => e.Name, Names)
            .ToList();
    }

    /// <summary>The spelling used by the most recent row of a group.</summary>
    private static string Latest(IEnumerable<TokenUsageDailyRow> rows, Func<TokenUsageDailyRow, string> name) =>
        name(rows.OrderByDescending(r => r.ReportDate).First());

    private sealed class PairComparer : IEqualityComparer<(string Model, string Project)>
    {
        public bool Equals((string Model, string Project) a, (string Model, string Project) b) =>
            Names.Equals(a.Model, b.Model) && Names.Equals(a.Project, b.Project);

        public int GetHashCode((string Model, string Project) k) =>
            HashCode.Combine(Names.GetHashCode(k.Model), Names.GetHashCode(k.Project));
    }
}
