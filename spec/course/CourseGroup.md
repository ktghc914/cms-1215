# Build Spec for CourseGroup
- database schema: `.\database\course.sql`

---

## Summary

`CourseGroup` is a named series of courses (e.g. 「ITIL系列認證」, 「Azure雲端系列」). Each row is just a
description. A course optionally belongs to one group (`Course.CourseGroup_pkid`, nullable), and partners list
groups on their menus through `PartnerCourseGroup`. 215 rows today.

| Item | Detail |
|------|--------|
| Primary Key | `pkid` smallint IDENTITY |
| Foreign Keys | None |
| Required Fields | `Description` |
| N-N Relationships | N/A (`PartnerCourseGroup` is a child entity, see below) |
| Primary-Foreign Links | `Course.CourseGroup_pkid`, `PartnerCourseGroup.CourseGroup_pkid` |
| Query Filters | keyword (`Description`) |
| Default Sort | `pkid DESC` (no DisplayOrder column; newest first) |

---

## Localization

### Chinese Table Name

- CourseGroup: 課程群組
- Description: 課程系列分組

### Chinese Column Names

- pkid: 主代碼
- Description: 群組名稱
- CourseCount (computed): 課程數
- PartnerCourseGroupCount (computed): 廠商課程群組數

---

## Required Fields

Required (NOT NULL):
- `Description` — nvarchar(100) (existing data max 45 chars)

Optional (nullable): none.

---

## Foreign Keys

N/A

---

## Foreign-Primary Links

N/A

---

## Primary-Foreign Links

| Child table | FK column | Column header | Button | Target route | Query param |
|---|---|---|---|---|---|
| Course | `CourseGroup_pkid` (nullable) | 對應課程 | 查看課程 (`pi pi-book`) | `/courses?courseGroupPkid={pkid}` | `courseGroupPkid` |
| PartnerCourseGroup | `CourseGroup_pkid` | 對應廠商課程群組 | 查看廠商課程群組 (`pi pi-sitemap`) | `/partner-course-groups?courseGroupPkid={pkid}` | `courseGroupPkid` |

**Course link built** (with the Course feature): detail shows a 查看課程 button next to 課程數 and the list's 課程數 cell links to the same `/courses?…` route.

**Deferred:** PartnerCourseGroup doesn't exist yet, so it shows a **count** instead of a link button; add the
button when PartnerCourseGroup is built.

Delete is blocked (409) while either count is > 0 — neither FK cascades. (`Course.CourseGroup_pkid` is nullable,
but we do not null it out on delete: the user must reassign courses first.)

---

## N-N Relationships

N/A. `PartnerCourseGroup` (Partner ↔ CourseGroup) is **not** a pure junction: it has its own `pkid`,
`DisplayOrder` and `Description`, and `Promotion2.RelatedPartnerCourseGroup_pkid` points at it. It is a child
entity with its own CRUD later — **no Partner multiselect** on this form and no delete-then-reinsert.

---

## Query Filters

- **keyword**: LIKE (escaped) on `Description`
- No FK, bool or date columns, so no other filters.

---

## Lookup Endpoints Required

| Route | Status | Returns |
|-------|--------|---------|
| `GET /api/lookups/courseGroups` | New | `{ pkid, description }[]` ordered by `Description, pkid` (for Course / PartnerCourseGroup dropdowns; 215 rows → `[filter]="true"` + `[virtualScroll]="true" [virtualScrollItemSize]="43"`) |

---

## API Endpoints

| Method | Route | Notes |
|--------|-------|-------|
| `GET` | `/api/courseGroups` | List all |
| `POST` | `/api/courseGroups/query` | Filtered query (body: `CourseGroupQuery`) |
| `GET` | `/api/courseGroups/{id:int}` | Get by pkid; 404 if missing or outside smallint range |
| `POST` | `/api/courseGroups` | Create (IDENTITY pkid); 201 + Location |
| `PUT` | `/api/courseGroups` | Update (pkid from body); 204 / 404 |
| `DELETE` | `/api/courseGroups/{id:int}` | 204 / 404; **409** if referenced by Course or PartnerCourseGroup |

No auth exceptions.

---

## Backend Notes

### Models

```csharp
public class CourseGroup
{
    public short Pkid { get; set; }
    public string Description { get; set; } = string.Empty;
    public int CourseCount { get; set; }              // subquery counts, read-only
    public int PartnerCourseGroupCount { get; set; }
    public int InUseCount => CourseCount + PartnerCourseGroupCount; // drives the 409
}

public class CourseGroupRequest
{
    public short Pkid { get; set; }                   // ignored on create (IDENTITY); key on update
    [Required, StringLength(100)] public string Description { get; set; } = string.Empty;
}

public class CourseGroupQuery { public string? Keyword { get; set; } }

public class CourseGroupLookup { public short Pkid; public string Description; }
```

The controller trims `Description`; a whitespace-only value returns 400.

### SQL — SELECT

```sql
SELECT g.pkid AS Pkid, g.Description,
       (SELECT COUNT(*) FROM dbo.Course c              WHERE c.CourseGroup_pkid = g.pkid)  AS CourseCount,
       (SELECT COUNT(*) FROM dbo.PartnerCourseGroup pg WHERE pg.CourseGroup_pkid = g.pkid) AS PartnerCourseGroupCount
FROM dbo.CourseGroup g
ORDER BY g.pkid DESC
```

### SQL — INSERT

```sql
INSERT INTO dbo.CourseGroup (Description) VALUES (@Description);
SELECT CAST(SCOPE_IDENTITY() AS smallint);
```

### SQL — UPDATE

```sql
UPDATE dbo.CourseGroup SET Description = @Description WHERE pkid = @Pkid
```

### SQL — DELETE

`DELETE FROM dbo.CourseGroup WHERE pkid = @pkid` — the controller checks both counts first and returns 409.

### Special Column Notes

- No `nchar`, date/time or computed DB columns.
- `Description` has **no UNIQUE constraint** and two descriptions are duplicated today, so uniqueness is not enforced.
- RowAudit: the codebase has no `RowAuditWriter` / `RowAuditBadgeComponent` yet, so no audit logging (same as Partner).

---

## Frontend Notes

### Routes

| Path | Component |
|------|-----------|
| `/course-groups` | `CourseGroupList` |
| `/course-groups/new` | `CourseGroupForm` |
| `/course-groups/:id` | `CourseGroupDetail` |
| `/course-groups/:id/edit` | `CourseGroupForm` |

### Angular model

```ts
export interface CourseGroup { pkid: number; description: string; courseCount: number;
  partnerCourseGroupCount: number; inUseCount: number; }
export interface CourseGroupRequest { pkid: number; description: string; }
export interface CourseGroupQuery { keyword?: string | null; }
export interface CourseGroupLookup { pkid: number; description: string; }
```

Service: numeric PK, so `getById(id: number)` / `delete(id: number)` (no `encodeURIComponent`).

### List

Columns: 主代碼, 群組名稱, 課程數, 廠商課程群組數, 操作 (view / edit / delete).
Default sort `pkid` DESC. Filter drawer: keyword only.

### Delete Confirmation Message

```
確定要刪除主代碼 <b>${item.pkid}</b>「${item.description}」？
```
If any count > 0, append a warning that it is in use (API will refuse with 409).

### Session Storage Keys

| Key | Contents |
|-----|----------|
| `course-group-list-filters` | Last query filter values |
| `course-group-list-sort` | `{ field, order }` |
| `course-group-list-page` | `{ first, rows }` |

No incoming query params.

### Detail

`.card` 課程群組資料: 主代碼, 群組名稱.
`.card` 使用狀況: 課程數, 廠商課程群組數.

### Form

| Field | Widget | Notes |
|---|---|---|
| pkid | read-only text (edit only) | IDENTITY — hidden on add |
| description | `pInputText` | required, not blank, max 100, trimmed before save |

Same header-actions layout as Partner (no separate sticky toolbar).

### Special Form Behaviors / Sub-panels

N/A — no Partner multiselect (see N-N above).

---

## Sidebar

Existing group `課程管理 Course` → `課程群組 CourseGroup`, icon `pi pi-sitemap`, route `/course-groups` (after Partner).

---

## Tests

| Side | File | Covers |
|---|---|---|
| Backend | `CMS.API.Tests/CourseGroupsApiTests.cs` | list order, keyword filter (incl. LIKE wildcard literal), get (found / 404 / out of range), create (201 + Location, trim, 400 validation), update (204 / 404 / 400), delete (204 / 404 / 409 for each child), lookup |
| Backend | `CMS.API.Tests/FakeCourseGroupRepository.cs` | in-memory repo |
| Frontend | `course-group.service.spec.ts` | URL / verb per method; lookup URL |
| Frontend | `course-group-list.spec.ts`, `-detail.spec.ts`, `-form.spec.ts` | render, session storage, delete confirm, required field, edit patch |

---

## Files

| Action | File |
|---|---|
| New | `src/CMS.API/Models/CourseGroup.cs`, `CourseGroupRequest.cs`, `CourseGroupQuery.cs`, `CourseGroupLookup.cs` |
| New | `src/CMS.API/Repositories/ICourseGroupRepository.cs`, `CourseGroupRepository.cs` |
| New | `src/CMS.API/Controllers/CourseGroupsController.cs` |
| Modify | `src/CMS.API/Program.cs`, `Controllers/LookupsController.cs`, `Repositories/ILookupRepository.cs`, `LookupRepository.cs` |
| New | `src/CMS.API.Tests/CourseGroupsApiTests.cs`, `FakeCourseGroupRepository.cs` |
| Modify | `src/CMS.API.Tests/CmsApiFactory.cs` |
| New | `src/CMS.NG/src/app/features/course-groups/**` (model, service, testing, list, detail, form + specs) |
| Modify | `src/CMS.NG/src/app/app.routes.ts`, `app.ts`, `core/lookup.service.ts` |
