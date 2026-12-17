USE [CMS]
GO
/*
  Agent token usage report: TokenUsageSession (per-session ledger), TokenUsageDaily (rollup per
  UserId + Taipei date + Project + Model) and ModelPrice (USD per million tokens, seed-only).
  Idempotent: tables are created only when missing. No FKs (UserId is self-reported text, not AppUser).
  pkid is an IDENTITY column that is NOT the primary key. Token usage tables are exempt from row audit (ADR 0001).
  Seed prices live in database\modelprice.sql.
    sqlcmd -S ".\SQLEXPRESS" -E -C -b -f 65001 -i database\tokenreport.sql
*/
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO

/****** Object:  Table [dbo].[TokenUsageSession] ******/
IF OBJECT_ID(N'dbo.TokenUsageSession', N'U') IS NULL
CREATE TABLE [dbo].[TokenUsageSession](
	[SessionId] [nvarchar](100) NOT NULL,
	[Model] [nvarchar](100) NOT NULL,
	[pkid] [int] IDENTITY(1,1) NOT NULL,
	[UserId] [nvarchar](320) NOT NULL,
	[Project] [nvarchar](200) NOT NULL,
	[EndedAt] [datetimeoffset](7) NOT NULL,
	[ReportDate] [date] NOT NULL,
	[InputTokens] [bigint] NOT NULL,
	[CacheWriteTokens] [bigint] NOT NULL,
	[CacheReadTokens] [bigint] NOT NULL,
	[OutputTokens] [bigint] NOT NULL,
	[ReceivedTime] [datetime2](7) NOT NULL CONSTRAINT [DF_TokenUsageSession_ReceivedTime] DEFAULT (SYSDATETIME()),
 CONSTRAINT [PK_TokenUsageSession] PRIMARY KEY CLUSTERED ([SessionId] ASC, [Model] ASC)
) ON [PRIMARY]
GO

/* Daily recompute reads the ledger by (UserId, ReportDate, Project). */
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_TokenUsageSession_Daily' AND object_id = OBJECT_ID(N'dbo.TokenUsageSession'))
CREATE NONCLUSTERED INDEX [IX_TokenUsageSession_Daily] ON [dbo].[TokenUsageSession] ([UserId], [ReportDate], [Project])
GO

/****** Object:  Table [dbo].[TokenUsageDaily] ******/
IF OBJECT_ID(N'dbo.TokenUsageDaily', N'U') IS NULL
CREATE TABLE [dbo].[TokenUsageDaily](
	[UserId] [nvarchar](320) NOT NULL,
	[ReportDate] [date] NOT NULL,
	[Project] [nvarchar](200) NOT NULL,
	[Model] [nvarchar](100) NOT NULL,
	[pkid] [int] IDENTITY(1,1) NOT NULL,
	[InputTokens] [bigint] NOT NULL,
	[CacheWriteTokens] [bigint] NOT NULL,
	[CacheReadTokens] [bigint] NOT NULL,
	[OutputTokens] [bigint] NOT NULL,
	[Cost] [decimal](18, 6) NULL,
	[UpdatedTime] [datetime2](7) NOT NULL CONSTRAINT [DF_TokenUsageDaily_UpdatedTime] DEFAULT (SYSDATETIME()),
 CONSTRAINT [PK_TokenUsageDaily] PRIMARY KEY CLUSTERED ([UserId] ASC, [ReportDate] ASC, [Project] ASC, [Model] ASC)
) ON [PRIMARY]
GO

/****** Object:  Table [dbo].[ModelPrice] ******/
IF OBJECT_ID(N'dbo.ModelPrice', N'U') IS NULL
CREATE TABLE [dbo].[ModelPrice](
	[Model] [nvarchar](100) NOT NULL,
	[EffectiveFrom] [date] NOT NULL,
	[pkid] [int] IDENTITY(1,1) NOT NULL,
	[InputPerMTok] [decimal](18, 6) NOT NULL,
	[CacheWritePerMTok] [decimal](18, 6) NOT NULL,
	[CacheReadPerMTok] [decimal](18, 6) NOT NULL,
	[OutputPerMTok] [decimal](18, 6) NOT NULL,
 CONSTRAINT [PK_ModelPrice] PRIMARY KEY CLUSTERED ([Model] ASC, [EffectiveFrom] ASC)
) ON [PRIMARY]
GO
