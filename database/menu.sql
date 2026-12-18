USE [CMS]
GO
/*
  Dynamic menu: MenuGroup -> MenuItem (two levels) and MenuItemRole grants.
  Idempotent: tables, indexes and FKs are created only when missing, and every seed row is inserted only when
  its key is missing, so the script can be re-run as later tickets append rows. Re-running never overwrites
  rows an administrator has edited.
  FKs don't cascade (see CLAUDE.md): deletes are guarded by the API.
  Run as UTF-8, or the Chinese labels are garbled:
    sqlcmd -S ".\SQLEXPRESS" -E -C -b -f 65001 -i database\menu.sql
*/
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO

/****** Object:  Table [dbo].[MenuGroup] ******/
IF OBJECT_ID(N'dbo.MenuGroup', N'U') IS NULL
CREATE TABLE [dbo].[MenuGroup](
	[MenuGroupId] [nvarchar](50) NOT NULL,
	[pkid] [int] IDENTITY(1,1) NOT NULL,
	[LabelZh] [nvarchar](100) NOT NULL,
	[LabelEn] [nvarchar](100) NOT NULL,
	[Icon] [nvarchar](100) NULL,
	[SortOrder] [int] NOT NULL CONSTRAINT [DF_MenuGroup_SortOrder] DEFAULT ((0)),
	[IsActive] [bit] NOT NULL CONSTRAINT [DF_MenuGroup_IsActive] DEFAULT ((1)),
 CONSTRAINT [PK_MenuGroup] PRIMARY KEY CLUSTERED ([MenuGroupId] ASC)
) ON [PRIMARY]
GO

/****** Object:  Table [dbo].[MenuItem] ******/
IF OBJECT_ID(N'dbo.MenuItem', N'U') IS NULL
CREATE TABLE [dbo].[MenuItem](
	[MenuItemId] [nvarchar](50) NOT NULL,
	[pkid] [int] IDENTITY(1,1) NOT NULL,
	[MenuGroupId] [nvarchar](50) NOT NULL,
	[LabelZh] [nvarchar](100) NOT NULL,
	[LabelEn] [nvarchar](100) NOT NULL,
	[Route] [nvarchar](200) NOT NULL,
	[Icon] [nvarchar](100) NULL,
	[SortOrder] [int] NOT NULL CONSTRAINT [DF_MenuItem_SortOrder] DEFAULT ((0)),
	[IsActive] [bit] NOT NULL CONSTRAINT [DF_MenuItem_IsActive] DEFAULT ((1)),
 CONSTRAINT [PK_MenuItem] PRIMARY KEY CLUSTERED ([MenuItemId] ASC),
 CONSTRAINT [CK_MenuItem_Route] CHECK ([Route] LIKE N'/%')
) ON [PRIMARY]
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_MenuItem_Route' AND object_id = OBJECT_ID(N'dbo.MenuItem'))
CREATE UNIQUE NONCLUSTERED INDEX [UX_MenuItem_Route] ON [dbo].[MenuItem] ([Route] ASC)
GO
IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = N'FK_MenuItem_MenuGroup')
ALTER TABLE [dbo].[MenuItem] WITH CHECK ADD CONSTRAINT [FK_MenuItem_MenuGroup] FOREIGN KEY([MenuGroupId])
REFERENCES [dbo].[MenuGroup] ([MenuGroupId])
GO

/****** Object:  Table [dbo].[MenuItemRole] (pure junction: no pkid, no data columns) ******/
IF OBJECT_ID(N'dbo.MenuItemRole', N'U') IS NULL
CREATE TABLE [dbo].[MenuItemRole](
	[RoleId] [nvarchar](200) NOT NULL,
	[MenuItemId] [nvarchar](50) NOT NULL,
 CONSTRAINT [PK_MenuItemRole] PRIMARY KEY CLUSTERED ([RoleId] ASC, [MenuItemId] ASC)
) ON [PRIMARY]
GO
IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = N'FK_MenuItemRole_AppRole')
ALTER TABLE [dbo].[MenuItemRole] WITH CHECK ADD CONSTRAINT [FK_MenuItemRole_AppRole] FOREIGN KEY([RoleId])
REFERENCES [dbo].[AppRole] ([RoleId])
GO
IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = N'FK_MenuItemRole_MenuItem')
ALTER TABLE [dbo].[MenuItemRole] WITH CHECK ADD CONSTRAINT [FK_MenuItemRole_MenuItem] FOREIGN KEY([MenuItemId])
REFERENCES [dbo].[MenuItem] ([MenuItemId])
GO

/****** Seed: today's sidebar (insert-if-missing) ******/
INSERT INTO dbo.MenuGroup (MenuGroupId, LabelZh, LabelEn, Icon, SortOrder, IsActive)
SELECT v.MenuGroupId, v.LabelZh, v.LabelEn, v.Icon, v.SortOrder, 1
FROM (VALUES
	(N'Home',   N'首頁',     N'Home',   N'pi pi-home',   10),
	(N'Admin',  N'系統管理', N'Admin',  N'pi pi-shield', 20),
	(N'Course', N'課程管理', N'Course', N'pi pi-book',   30)
) AS v (MenuGroupId, LabelZh, LabelEn, Icon, SortOrder)
WHERE NOT EXISTS (SELECT 1 FROM dbo.MenuGroup g WHERE g.MenuGroupId = v.MenuGroupId);
GO

INSERT INTO dbo.MenuItem (MenuItemId, MenuGroupId, LabelZh, LabelEn, Route, Icon, SortOrder, IsActive)
SELECT v.MenuItemId, v.MenuGroupId, v.LabelZh, v.LabelEn, v.Route, v.Icon, v.SortOrder, 1
FROM (VALUES
	(N'FeaturedPromoItem', N'Home',   N'上稿作業', N'FeaturedPromoItem', N'/featured-promo-items', N'pi pi-megaphone', 10),
	(N'AppUser',           N'Admin',  N'使用者',   N'AppUser',           N'/app-users',            N'pi pi-users',     10),
	(N'AppRole',           N'Admin',  N'角色',     N'AppRole',           N'/app-roles',            N'pi pi-id-card',   20),
	(N'PublishStatus',     N'Admin',  N'發布狀態', N'PublishStatus',     N'/publish-statuses',     N'pi pi-flag',      30),
	(N'Course',            N'Course', N'課程',     N'Course',            N'/courses',              N'pi pi-book',      10),
	(N'Partner',           N'Course', N'合作廠商', N'Partner',           N'/partners',             N'pi pi-briefcase', 20),
	(N'CourseGroup',       N'Course', N'課程群組', N'CourseGroup',       N'/course-groups',        N'pi pi-sitemap',   30)
) AS v (MenuItemId, MenuGroupId, LabelZh, LabelEn, Route, Icon, SortOrder)
WHERE NOT EXISTS (SELECT 1 FROM dbo.MenuItem i WHERE i.MenuItemId = v.MenuItemId);
GO

/****** Seed: grants. User gets every Home and Course item; nothing in Admin. Admin needs no rows (sees all). ******/
INSERT INTO dbo.MenuItemRole (RoleId, MenuItemId)
SELECT v.RoleId, v.MenuItemId
FROM (VALUES
	(N'User', N'FeaturedPromoItem'),
	(N'User', N'Course'),
	(N'User', N'Partner'),
	(N'User', N'CourseGroup')
) AS v (RoleId, MenuItemId)
WHERE EXISTS (SELECT 1 FROM dbo.AppRole r WHERE r.RoleId = v.RoleId)
  AND NOT EXISTS (SELECT 1 FROM dbo.MenuItemRole x WHERE x.RoleId = v.RoleId AND x.MenuItemId = v.MenuItemId);
GO

/****** Seed: 選單群組 MenuGroup (#4). Admin group, Admin-only (no User grant). ******/
INSERT INTO dbo.MenuItem (MenuItemId, MenuGroupId, LabelZh, LabelEn, Route, Icon, SortOrder, IsActive)
SELECT N'MenuGroup', N'Admin', N'選單群組', N'MenuGroup', N'/menu-groups', N'pi pi-folder', 40, 1
WHERE NOT EXISTS (SELECT 1 FROM dbo.MenuItem WHERE MenuItemId = N'MenuGroup');
GO

/****** Seed: 選單項目 MenuItem (#5). Admin only: no User grant. ******/
INSERT INTO dbo.MenuItem (MenuItemId, MenuGroupId, LabelZh, LabelEn, [Route], Icon, SortOrder, IsActive)
SELECT N'MenuItem', N'Admin', N'選單項目', N'MenuItem', N'/menu-items', N'pi pi-list', 50, 1
WHERE NOT EXISTS (SELECT 1 FROM dbo.MenuItem WHERE MenuItemId = N'MenuItem');
GO

/****** Seed: 選單權限 MenuAuthorization (#6). Admin only: not granted to User. ******/
INSERT INTO dbo.MenuItem (MenuItemId, MenuGroupId, LabelZh, LabelEn, Route, Icon, SortOrder, IsActive)
SELECT N'MenuAuthorization', N'Admin', N'選單權限', N'MenuAuthorization', N'/menu-authorization', N'pi pi-lock', 60, 1
WHERE NOT EXISTS (SELECT 1 FROM dbo.MenuItem WHERE MenuItemId = N'MenuAuthorization');
GO

/****** Seed: 代理 Token 用量 TokenReport (#11). Admin only: no MenuItemRole grants. ******/
INSERT INTO dbo.MenuItem (MenuItemId, MenuGroupId, LabelZh, LabelEn, Route, Icon, SortOrder, IsActive)
SELECT N'TokenReport', N'Admin', N'代理 Token 用量', N'Agent Token Usage', N'/token-report', N'pi pi-chart-bar', 70, 1
WHERE NOT EXISTS (SELECT 1 FROM dbo.MenuItem WHERE MenuItemId = N'TokenReport');
GO

/****** Seed: 代理 Token 儀表板 TokenDashboard. Admin only: no MenuItemRole grants. ******/
INSERT INTO dbo.MenuItem (MenuItemId, MenuGroupId, LabelZh, LabelEn, Route, Icon, SortOrder, IsActive)
SELECT N'TokenDashboard', N'Admin', N'代理 Token 儀表板', N'Token Dashboard', N'/token-dashboard', N'pi pi-chart-line', 71, 1
WHERE NOT EXISTS (SELECT 1 FROM dbo.MenuItem WHERE MenuItemId = N'TokenDashboard');
GO
