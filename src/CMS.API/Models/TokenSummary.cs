namespace CMS.API.Models;

/// <summary>
/// GET /api/TokenReport/summary response: the current window against the equally long one before it.
/// Costs are the stored list-price estimates. Every cost, delta and percent is null when it cannot be stated
/// honestly (unpriced usage, too little history); no display strings are produced here.
/// </summary>
public class TokenSummary
{
    /// <summary>Today in Asia/Taipei, the clock the default window ends on.</summary>
    public DateOnly Today { get; set; }
    public TokenSummaryWindow Current { get; set; } = new();
    public TokenSummaryWindow Previous { get; set; } = new();

    /// <summary>True when data under the user filter starts on or before the previous window's first day.</summary>
    public bool HasHistory { get; set; }

    /// <summary>Latest ReportDate under all filters, or null when there are no rows. Not a completeness signal.</summary>
    public DateOnly? LatestReportedDate { get; set; }

    public TokenSummaryComparison Comparison { get; set; } = new();
    public TokenSummaryDriver? TopDriver { get; set; }
    public List<TokenSummaryEntry> ByModel { get; set; } = [];
    public List<TokenSummaryEntry> ByProject { get; set; } = [];
}

public class TokenSummaryWindow
{
    public DateOnly From { get; set; }
    public DateOnly To { get; set; }

    /// <summary>Sum of priced rows: 0 when the window has no rows, null when it has rows and none is priced.</summary>
    public decimal? Cost { get; set; }
    public int NoPriceRows { get; set; }
    public List<TokenSummaryUnpricedModel> UnpricedModels { get; set; } = [];
    public long InputTokens { get; set; }
    public long CacheWriteTokens { get; set; }
    public long CacheReadTokens { get; set; }
    public long OutputTokens { get; set; }

    /// <summary>One point per day of the window, oldest first. Cost is 0 for a day without rows and null when all its rows are unpriced.</summary>
    public List<TokenSummaryDay> Daily { get; set; } = [];
}

public class TokenSummaryUnpricedModel
{
    public string Model { get; set; } = "";

    /// <summary>Earliest unpriced ReportDate of this model under the current filters, over all loaded rows.</summary>
    public DateOnly EarliestDate { get; set; }
}

public class TokenSummaryDay
{
    public DateOnly Date { get; set; }
    public decimal? Cost { get; set; }
    public int UnpricedRows { get; set; }
}

public class TokenSummaryComparison
{
    public decimal? Delta { get; set; }

    /// <summary>In percent units (12.5 means +12.5%). Null unless <see cref="Reason"/> is <c>ok</c>.</summary>
    public decimal? Percent { get; set; }

    /// <summary>ok | no-history | previous-unknown | partial-pricing | current-empty | previous-zero.</summary>
    public string Reason { get; set; } = "";
}

public class TokenSummaryDriver
{
    public string Model { get; set; } = "";
    public string Project { get; set; } = "";
    public decimal Cost { get; set; }

    /// <summary>Share of the current window's priced cost (0..1); null when that total is 0.</summary>
    public decimal? Share { get; set; }
}

/// <summary>One model or project across both windows. A null cost means every row of it in that window is unpriced.</summary>
public class TokenSummaryEntry
{
    public string Name { get; set; } = "";
    public decimal? Current { get; set; }
    public decimal? Previous { get; set; }
    public decimal? Delta { get; set; }
    public decimal? Percent { get; set; }

    /// <summary>No previous spend while the previous window is comparable.</summary>
    public bool IsNew { get; set; }

    /// <summary>Unpriced rows of this entry across both windows.</summary>
    public int UnpricedRows { get; set; }
}
