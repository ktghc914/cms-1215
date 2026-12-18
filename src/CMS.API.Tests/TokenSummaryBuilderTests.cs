using CMS.API.Models;
using CMS.API.Reporting;

namespace CMS.API.Tests;

/// <summary>The dashboard summary rules, on plain rows (no host, no clock).</summary>
public class TokenSummaryBuilderTests
{
    // Current window 2026-12-12..18 (7 days), previous window 2026-12-05..11, today 2026-12-18.
    private static readonly DateOnly From = new(2026, 12, 12);
    private static readonly DateOnly To = new(2026, 12, 18);

    private static TokenUsageDailyRow Row(string date, string model, string project, decimal? cost, long input = 100) => new()
    {
        ReportDate = DateOnly.Parse(date), UserId = "a@x.com", Project = project, Model = model,
        InputTokens = input, CacheWriteTokens = 10, CacheReadTokens = 1000, OutputTokens = 5, Cost = cost,
    };

    private static TokenSummary Build(IReadOnlyList<TokenUsageDailyRow> rows, string? project = null, string? model = null,
        DateOnly? from = null, DateOnly? to = null) =>
        TokenSummaryBuilder.Build(rows, project, model, from ?? From, to ?? To, To);

    /// <summary>An old row, so the previous window counts as having history.</summary>
    private static TokenUsageDailyRow History() => Row("2026-11-01", "opus", "p/old", 1m);

    // ---- totals, comparison, daily series ----

    [Fact]
    public void PricedWindows_SumCostAndCompareInPercentUnits()
    {
        var s = Build([History(), Row("2026-12-06", "opus", "p/one", 10m), Row("2026-12-13", "opus", "p/one", 12m), Row("2026-12-18", "opus", "p/one", 3m)]);

        Assert.Equal(15m, s.Current.Cost);
        Assert.Equal(10m, s.Previous.Cost);
        Assert.True(s.HasHistory);
        Assert.Equal("ok", s.Comparison.Reason);
        Assert.Equal(5m, s.Comparison.Delta);
        Assert.Equal(50m, s.Comparison.Percent);
        Assert.Equal(new DateOnly(2026, 12, 12), s.Current.From);
        Assert.Equal(new DateOnly(2026, 12, 5), s.Previous.From);
        Assert.Equal(new DateOnly(2026, 12, 11), s.Previous.To);
    }

    [Fact]
    public void Tokens_AreSummedPerWindow()
    {
        var s = Build([History(), Row("2026-12-13", "opus", "p", 1m, input: 7), Row("2026-12-14", "opus", "p", 1m, input: 3)]);

        Assert.Equal(10, s.Current.InputTokens);
        Assert.Equal(20, s.Current.CacheWriteTokens);
        Assert.Equal(2000, s.Current.CacheReadTokens);
        Assert.Equal(10, s.Current.OutputTokens);
    }

    [Fact]
    public void Daily_HasOnePointPerDay_MissingDaysAreZero_UnpricedDaysAreNull()
    {
        var s = Build([History(), Row("2026-12-13", "opus", "p", 2m), Row("2026-12-15", "new", "p", null), Row("2026-12-17", "opus", "p", 1m), Row("2026-12-17", "new", "p", null)]);

        Assert.Equal(7, s.Current.Daily.Count);
        Assert.Equal(new DateOnly(2026, 12, 12), s.Current.Daily[0].Date);
        Assert.Equal(0m, s.Current.Daily[0].Cost);
        Assert.Equal(2m, s.Current.Daily[1].Cost);
        Assert.Null(s.Current.Daily[3].Cost);                 // 12-15: only unpriced rows
        Assert.Equal(1, s.Current.Daily[3].UnpricedRows);
        Assert.Equal(1m, s.Current.Daily[5].Cost);            // 12-17: mixed day keeps the priced sum ...
        Assert.Equal(1, s.Current.Daily[5].UnpricedRows);     // ... and is marked
        Assert.Equal(7, s.Previous.Daily.Count);
    }

    // ---- history ----

    [Fact]
    public void ShortHistory_HidesPreviousFigures()
    {
        // Earliest data (12-06) is after the previous window's start (12-05): no honest comparison.
        var s = Build([Row("2026-12-06", "opus", "p", 4m), Row("2026-12-13", "opus", "p", 6m)]);

        Assert.False(s.HasHistory);
        Assert.Equal("no-history", s.Comparison.Reason);
        Assert.Null(s.Previous.Cost);
        Assert.Empty(s.Previous.Daily);
        Assert.Null(s.Comparison.Delta);
        Assert.Null(s.Comparison.Percent);
        var entry = Assert.Single(s.ByModel);
        Assert.Null(entry.Previous);
        Assert.Null(entry.Delta);
        Assert.Null(entry.Percent);
        Assert.False(entry.IsNew);
    }

    [Theory]
    [InlineData("2026-12-05", true)]    // on the previous window's first day
    [InlineData("2026-12-06", false)]   // one day later
    public void HistoryBoundary(string firstDay, bool expected)
    {
        var s = Build([Row(firstDay, "opus", "p", 1m), Row("2026-12-13", "opus", "p", 1m)]);

        Assert.Equal(expected, s.HasHistory);
    }

    [Fact]
    public void History_IsJudgedUnderTheUserFilterOnly_NotTheProjectOrModelFilter()
    {
        // The user has data since 11-01, but project p/new only started this week.
        var s = Build([History(), Row("2026-12-13", "opus", "p/new", 5m)], project: "p/new");

        Assert.True(s.HasHistory);
        Assert.Equal("previous-zero", s.Comparison.Reason);
        Assert.Equal(0m, s.Previous.Cost);
        Assert.Equal(5m, s.Comparison.Delta);
        Assert.Null(s.Comparison.Percent);
    }

    [Fact]
    public void NoRowsAtAll_ReportsEmptyWithoutNumbersOrDates()
    {
        var s = Build([]);

        Assert.False(s.HasHistory);
        Assert.Null(s.LatestReportedDate);
        Assert.Equal(0m, s.Current.Cost);
        Assert.Equal(0, s.Current.NoPriceRows);
        Assert.Null(s.TopDriver);
        Assert.Empty(s.ByModel);
        Assert.Empty(s.ByProject);
    }

    [Fact]
    public void PastRange_WithLaterData_StillReportsTheLatestReportedDate()
    {
        var past = Build([Row("2026-10-01", "opus", "p", 1m), Row("2026-12-17", "opus", "p", 9m)],
            from: new DateOnly(2026, 10, 10), to: new DateOnly(2026, 10, 16));

        Assert.Equal(new DateOnly(2026, 12, 17), past.LatestReportedDate);
        Assert.Equal(0m, past.Current.Cost);
    }

    // ---- comparison reasons ----

    [Fact]
    public void ZeroPreviousTotal_WithHistory_HasNoPercent()
    {
        var s = Build([History(), Row("2026-12-13", "opus", "p", 5m)]);

        Assert.Equal("previous-zero", s.Comparison.Reason);
        Assert.Equal(5m, s.Comparison.Delta);
        Assert.Null(s.Comparison.Percent);
    }

    [Fact]
    public void EmptyCurrentWindow_WithPreviousSpend_SaysSoAndHasNoPercent()
    {
        var s = Build([History(), Row("2026-12-06", "opus", "p", 8m)]);

        Assert.Equal("current-empty", s.Comparison.Reason);
        Assert.Equal(-8m, s.Comparison.Delta);
        Assert.Null(s.Comparison.Percent);
        Assert.Null(s.TopDriver);
    }

    [Fact]
    public void AllUnpricedCurrentWindow_IsUnknownNotZero()
    {
        var s = Build([History(), Row("2026-12-06", "opus", "p", 2m), Row("2026-12-13", "newmodel", "p", null)]);

        Assert.Null(s.Current.Cost);
        Assert.Equal(1, s.Current.NoPriceRows);
        Assert.Equal("partial-pricing", s.Comparison.Reason);
        Assert.Null(s.Comparison.Delta);
        Assert.Null(s.Comparison.Percent);
        Assert.Null(s.TopDriver);
        var banner = Assert.Single(s.Current.UnpricedModels);
        Assert.Equal("newmodel", banner.Model);
        Assert.Equal(new DateOnly(2026, 12, 13), banner.EarliestDate);
    }

    [Fact]
    public void UnpricedInPreviousWindowOnly_StillBlocksTheHeadlinePercent_ButNotUnaffectedEntries()
    {
        var s = Build([History(), Row("2026-12-06", "opus", "p", 10m), Row("2026-12-07", "newmodel", "p", null), Row("2026-12-13", "opus", "p", 15m)]);

        Assert.Equal("partial-pricing", s.Comparison.Reason);
        Assert.Null(s.Comparison.Percent);
        Assert.Equal(1, s.Previous.NoPriceRows);
        Assert.Equal(0, s.Current.NoPriceRows);
        var opus = s.ByModel.Single(e => e.Name == "opus");
        Assert.Equal(50m, opus.Percent);                       // unaffected entry keeps its percent
        var unknown = s.ByModel.Single(e => e.Name == "newmodel");
        Assert.Null(unknown.Previous);                         // unpriced previous is "no price", never $0
        Assert.Null(unknown.Percent);
        Assert.False(unknown.IsNew);
    }

    [Fact]
    public void PreviousAllUnpriced_IsReportedAsUnknown()
    {
        var s = Build([History(), Row("2026-12-06", "newmodel", "p", null), Row("2026-12-13", "opus", "p", 5m)]);

        Assert.Equal("previous-unknown", s.Comparison.Reason);
        Assert.Null(s.Previous.Cost);
    }

    [Fact]
    public void MixedPricedAndUnpriced_InOneModelProjectAndDay_KeepsPricedSumAndMarksIt()
    {
        var s = Build([History(), Row("2026-12-06", "opus", "p", 10m), Row("2026-12-13", "opus", "p", 6m), Row("2026-12-13", "opus", "p2", null)]);

        var model = Assert.Single(s.ByModel);
        Assert.Equal(6m, model.Current);
        Assert.Equal(1, model.UnpricedRows);
        Assert.Null(model.Percent);
        Assert.Equal(1, s.ByProject.Single(e => e.Name == "p2").UnpricedRows);
        Assert.Null(s.ByProject.Single(e => e.Name == "p2").Current);
        Assert.Equal(1, s.Current.Daily.Single(d => d.Date == new DateOnly(2026, 12, 13)).UnpricedRows);
    }

    // ---- breakdowns ----

    [Fact]
    public void Breakdowns_UseTheUnionOfBothWindows_NewAndGoneEntries()
    {
        var s = Build([History(), Row("2026-12-06", "old", "p", 4m), Row("2026-12-06", "kept", "p", 10m),
                       Row("2026-12-13", "kept", "p", 5m), Row("2026-12-13", "fresh", "p", 3m)]);

        Assert.Equal(["kept", "fresh", "old"], s.ByModel.Select(e => e.Name));   // current cost, descending
        var fresh = s.ByModel.Single(e => e.Name == "fresh");
        Assert.True(fresh.IsNew);
        Assert.Null(fresh.Percent);
        Assert.Equal(3m, fresh.Delta);
        var old = s.ByModel.Single(e => e.Name == "old");
        Assert.Equal(0m, old.Current);
        Assert.Equal(-4m, old.Delta);
        Assert.Equal(-100m, old.Percent);
        Assert.Equal(-50m, s.ByModel.Single(e => e.Name == "kept").Percent);
    }

    [Fact]
    public void CaseAndTrailingSpaceVariants_AreOneEntry_ShownWithTheLatestSpelling()
    {
        var s = Build([History(), Row("2026-12-06", "Opus", "My/Proj", 1m), Row("2026-12-13", "opus ", "my/proj", 2m), Row("2026-12-14", "OPUS", "MY/PROJ", 3m)]);

        var model = Assert.Single(s.ByModel);
        Assert.Equal("OPUS", model.Name);
        Assert.Equal(5m, model.Current);
        Assert.Equal(1m, model.Previous);
        Assert.Equal("MY/PROJ", Assert.Single(s.ByProject).Name);
    }

    [Fact]
    public void ProjectAndModelFilters_IgnoreCaseAndTrailingSpaces()
    {
        var s = Build([History(), Row("2026-12-13", "opus", "My/Proj", 2m), Row("2026-12-13", "sonnet", "other", 9m)], project: "my/proj ", model: "OPUS");

        Assert.Equal(2m, s.Current.Cost);
    }

    // ---- top driver ----

    [Fact]
    public void TopDriver_IsTheModelOnProjectWithMostCost_WithItsShare()
    {
        var s = Build([History(), Row("2026-12-13", "opus", "p/a", 6m), Row("2026-12-14", "opus", "p/a", 2m), Row("2026-12-13", "sonnet", "p/b", 2m)]);

        Assert.NotNull(s.TopDriver);
        Assert.Equal("opus", s.TopDriver!.Model);
        Assert.Equal("p/a", s.TopDriver.Project);
        Assert.Equal(8m, s.TopDriver.Cost);
        Assert.Equal(0.8m, s.TopDriver.Share);
    }

    [Fact]
    public void TopDriver_TiesBreakByModelThenProject()
    {
        var s = Build([History(), Row("2026-12-13", "b-model", "p/1", 5m), Row("2026-12-13", "a-model", "p/2", 5m), Row("2026-12-13", "a-model", "p/1", 5m)]);

        Assert.Equal("a-model", s.TopDriver!.Model);
        Assert.Equal("p/1", s.TopDriver.Project);
    }

    [Fact]
    public void TopDriver_IsOmitted_WhenTheCurrentWindowIsPartlyUnpriced_OrZero()
    {
        var partial = Build([History(), Row("2026-12-13", "opus", "p", 5m), Row("2026-12-13", "newmodel", "p", null)]);
        var zero = Build([History(), Row("2026-12-13", "opus", "p", 0m)]);

        Assert.Null(partial.TopDriver);
        Assert.Null(zero.TopDriver);
    }

    // ---- banner ----

    [Fact]
    public void UnpricedModels_EarliestDateLooksAtEveryLoadedRow_AndOddNamesAreLeftOut()
    {
        var s = Build([Row("2026-01-05", "newmodel", "p", null), History(), Row("2026-12-13", "newmodel", "p", null),
                       Row("2026-12-14", "bad\u0007name", "p", null)]);

        var banner = Assert.Single(s.Current.UnpricedModels);
        Assert.Equal("newmodel", banner.Model);
        Assert.Equal(new DateOnly(2026, 1, 5), banner.EarliestDate);
        Assert.Equal(2, s.Current.NoPriceRows);                 // the odd name is still counted
    }
}
