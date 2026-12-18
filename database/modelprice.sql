USE [CMS]
GO
/*
  Seed: ModelPrice (USD per million tokens). ModelPrice has no CRUD: to add or change a price, append a row to the
  VALUES list below (a new EffectiveFrom for a price change, so earlier dates keep the price that applied then)
  and re-run this script. Model must equal the model string Claude Code reports, exactly.
  Idempotent: a row is inserted only when (Model, EffectiveFrom) is missing; existing rows are never overwritten.
  Ends by back-filling TokenUsageDaily.Cost where it is NULL (rows reported before their model had a price).
  Matching is on the exact string: a dated ID such as claude-sonnet-4-5-20250929 does NOT match claude-sonnet-4-5,
  so each dated ID Claude Code reports needs its own row here (otherwise its cost stays NULL / "no price").
  Rates below are the published list prices at the time of writing: verify before relying on cost figures.
    sqlcmd -S ".\SQLEXPRESS" -E -C -b -f 65001 -i database\modelprice.sql
*/
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO

INSERT INTO dbo.ModelPrice (Model, EffectiveFrom, InputPerMTok, CacheWritePerMTok, CacheReadPerMTok, OutputPerMTok)
SELECT v.Model, v.EffectiveFrom, v.InputPerMTok, v.CacheWritePerMTok, v.CacheReadPerMTok, v.OutputPerMTok
FROM (VALUES
	(N'claude-opus-4-5',   CAST('2025-01-01' AS date), CAST(5.00 AS decimal(18,6)), CAST(6.25 AS decimal(18,6)), CAST(0.50 AS decimal(18,6)), CAST(25.00 AS decimal(18,6))),
	(N'claude-sonnet-4-5', CAST('2025-01-01' AS date), CAST(3.00 AS decimal(18,6)), CAST(3.75 AS decimal(18,6)), CAST(0.30 AS decimal(18,6)), CAST(15.00 AS decimal(18,6))),
	(N'claude-haiku-4-5',  CAST('2025-01-01' AS date), CAST(1.00 AS decimal(18,6)), CAST(1.25 AS decimal(18,6)), CAST(0.10 AS decimal(18,6)), CAST(5.00 AS decimal(18,6))),
	-- Sonnet 5.5: cache write is the 5-minute rate (1.25x input); cache read is 0.05x input. EffectiveFrom = first day it appears in TokenUsageDaily.
	(N'claude-sonnet-5-5', CAST('2026-12-17' AS date), CAST(2.00 AS decimal(18,6)), CAST(2.50 AS decimal(18,6)), CAST(0.10 AS decimal(18,6)), CAST(10.00 AS decimal(18,6)))
) AS v (Model, EffectiveFrom, InputPerMTok, CacheWritePerMTok, CacheReadPerMTok, OutputPerMTok)
WHERE NOT EXISTS (SELECT 1 FROM dbo.ModelPrice x WHERE x.Model = v.Model AND x.EffectiveFrom = v.EffectiveFrom);
GO

/****** Back-fill: price every daily row that has no cost yet (same formula as TokenUsageRepository). ******/
UPDATE d
SET Cost = CAST((CAST(d.InputTokens AS decimal(38, 6)) * p.InputPerMTok
               + CAST(d.CacheWriteTokens AS decimal(38, 6)) * p.CacheWritePerMTok
               + CAST(d.CacheReadTokens AS decimal(38, 6)) * p.CacheReadPerMTok
               + CAST(d.OutputTokens AS decimal(38, 6)) * p.OutputPerMTok) / 1000000 AS decimal(18, 6)),
    UpdatedTime = SYSDATETIME()
FROM dbo.TokenUsageDaily d
CROSS APPLY (
	SELECT TOP (1) mp.InputPerMTok, mp.CacheWritePerMTok, mp.CacheReadPerMTok, mp.OutputPerMTok
	FROM dbo.ModelPrice mp
	WHERE mp.Model = d.Model AND mp.EffectiveFrom <= d.ReportDate
	ORDER BY mp.EffectiveFrom DESC
) AS p
WHERE d.Cost IS NULL;
GO
