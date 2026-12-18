USE [CMS]
GO
/*
  Seed: ModelPrice (USD per million tokens). ModelPrice has no CRUD: to add or change a price, append a row to the
  VALUES list below (a new EffectiveFrom for a price change, so earlier dates keep the price that applied then)
  and re-run this script. Model must equal the model string Claude Code reports, exactly.
  Idempotent: a row is inserted only when (Model, EffectiveFrom) is missing; the insert never overwrites a row.
  Cache writes: the reporting hook counts 5-minute and 1-hour cache writes together and does not record which, so
  every row carries one flat cache-write rate, the 1-hour rate (2 x input). Any 5-minute cache writes are therefore
  overstated; this is deliberate (an overstated cost is safer to read than an understated one).
  The update below enforces CacheWritePerMTok = 2 x InputPerMTok on every row, then recomputes TokenUsageDaily.Cost
  for every priced row (not only NULL ones) whose stored value differs. Insert, update and recompute run in one
  transaction. A second run changes nothing (including UpdatedTime).
  Matching is on the exact string: a dated ID such as claude-sonnet-4-5-20250929 does NOT match claude-sonnet-4-5,
  so each dated ID Claude Code reports needs its own row here (otherwise its cost stays NULL / "no price").
  Rates below are the published list prices at the time of writing: verify before relying on cost figures.
    sqlcmd -S ".\SQLEXPRESS" -E -C -b -f 65001 -i database\modelprice.sql
*/
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
SET XACT_ABORT ON
GO

BEGIN TRANSACTION;

INSERT INTO dbo.ModelPrice (Model, EffectiveFrom, InputPerMTok, CacheWritePerMTok, CacheReadPerMTok, OutputPerMTok)
SELECT v.Model, v.EffectiveFrom, v.InputPerMTok, v.CacheWritePerMTok, v.CacheReadPerMTok, v.OutputPerMTok
FROM (VALUES
	(N'claude-opus-4-5',   CAST('2025-01-01' AS date), CAST(5.00 AS decimal(18,6)), CAST(10.00 AS decimal(18,6)), CAST(0.50 AS decimal(18,6)), CAST(25.00 AS decimal(18,6))),
	(N'claude-sonnet-4-5', CAST('2025-01-01' AS date), CAST(3.00 AS decimal(18,6)), CAST(6.00 AS decimal(18,6)),  CAST(0.30 AS decimal(18,6)), CAST(15.00 AS decimal(18,6))),
	(N'claude-haiku-4-5',  CAST('2025-01-01' AS date), CAST(1.00 AS decimal(18,6)), CAST(2.00 AS decimal(18,6)),  CAST(0.10 AS decimal(18,6)), CAST(5.00 AS decimal(18,6))),
	-- 5.5 models: cache read is 0.05x input. EffectiveFrom = first day each appears in the reported data.
	(N'claude-sonnet-5-5', CAST('2026-12-17' AS date), CAST(2.00 AS decimal(18,6)), CAST(4.00 AS decimal(18,6)),  CAST(0.10 AS decimal(18,6)), CAST(10.00 AS decimal(18,6))),
	(N'claude-opus-5-5',   CAST('2026-12-17' AS date), CAST(4.00 AS decimal(18,6)), CAST(8.00 AS decimal(18,6)),  CAST(0.20 AS decimal(18,6)), CAST(20.00 AS decimal(18,6)))
) AS v (Model, EffectiveFrom, InputPerMTok, CacheWritePerMTok, CacheReadPerMTok, OutputPerMTok)
WHERE NOT EXISTS (SELECT 1 FROM dbo.ModelPrice x WHERE x.Model = v.Model AND x.EffectiveFrom = v.EffectiveFrom);

/****** Flat 1-hour cache-write rate on every row (the insert above never overwrites an existing one). ******/
UPDATE dbo.ModelPrice
SET CacheWritePerMTok = InputPerMTok * 2
WHERE CacheWritePerMTok <> InputPerMTok * 2;

/****** Recompute: reprice every daily row whose stored cost is missing or differs (same formula as TokenUsageRepository). ******/
UPDATE d
SET Cost = c.NewCost,
    UpdatedTime = SYSDATETIME()
FROM dbo.TokenUsageDaily d
CROSS APPLY (
	SELECT TOP (1) mp.InputPerMTok, mp.CacheWritePerMTok, mp.CacheReadPerMTok, mp.OutputPerMTok
	FROM dbo.ModelPrice mp
	WHERE mp.Model = d.Model AND mp.EffectiveFrom <= d.ReportDate
	ORDER BY mp.EffectiveFrom DESC
) AS p
CROSS APPLY (
	SELECT CAST((CAST(d.InputTokens AS decimal(38, 6)) * p.InputPerMTok
	           + CAST(d.CacheWriteTokens AS decimal(38, 6)) * p.CacheWritePerMTok
	           + CAST(d.CacheReadTokens AS decimal(38, 6)) * p.CacheReadPerMTok
	           + CAST(d.OutputTokens AS decimal(38, 6)) * p.OutputPerMTok) / 1000000 AS decimal(18, 6)) AS NewCost
) AS c
WHERE d.Cost IS NULL OR d.Cost <> c.NewCost;

COMMIT TRANSACTION;
GO
