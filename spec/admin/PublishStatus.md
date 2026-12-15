# Build Spec for PublishStatus
- database schema: `.\database\admin.sql`

---

## Summary

`PublishStatus` is a small reference table of publishing states (草稿 / 上架中 / 已下架) used by `Course` and
`Promotion2`. Each row has a description and three flags telling the front site how to treat content in that state.
The PK `pkid` is a **user-entered `tinyint`** (not IDENTITY), so it is typed in on create and locked on edit.

| Item | Detail |
|------|--------|
| Primary Key | `pkid` tinyint, **not** IDENTITY (user-entered, immutable) |
| Foreign Keys | None |
| Required Fields | `pkid`, `Description`, `IsDraft`, `IsPublished`, `IsDiscontinued` |
| N-N Relationships | N/A |
| Primary-Foreign Links | `Course.PublishStatus_pkid`, `Promotion2.PublishStatus_pkid` |
| Query Filters | keyword (`Description`), `IsDraft`, `IsPublished`, `IsDiscontinued` (tri-state) |
| Default Sort | `pkid ASC` |

---

## Localization

### Chinese Table Name

- PublishStatus: 發布狀態
- Description: 課程／促銷活動的發布狀態代碼

### Chinese Column Names

- pkid: 主代碼
- Description: 狀態名稱
- IsDraft: 草稿
- IsPublished: 已上架
- IsDiscontinued: 已下架
- CourseCount (computed): 課程數
- Promotion2Count (computed): 促銷活動數

---

## Required Fields

Required (NOT NULL):
- `pkid` — user-entered, 1–255 (`tinyint`; 0 rejected so a missing value can't silently become key 0)
- `Description` — max 50
- `IsDraft`, `IsPublished`, `IsDiscontinued` — bit, default `false` in the form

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
| Course | `PublishStatus_pkid` | 對應課程 | 查看課程 (`pi pi-book`) | `/courses?publishStatusPkid={pkid}` | `publishStatusPkid` |
| Promotion2 | `PublishStatus_pkid` | 對應促銷活動 | 查看促銷活動 (`pi pi-megaphone`) | `/promotion2s?publishStatusPkid={pkid}` | `publishStatusPkid` |

**Course link built** (with the Course feature): detail shows a 查看課程 button next to 課程數 and the list's 課程數 cell links to the same `/courses?…` route.

**Deferred:** Promotion2 doesn't exist yet, so these routes would hit the `**` redirect.
For now, list and detail show **counts** (`CourseCount`, `Promotion2Count`) instead of link buttons. Add the
buttons when those features are built.

Delete is blocked (409) while either count is > 0 (the FKs have no cascade).

---

## N-N Relationships

N/A

---

## Query Filters

- **keyword**: LIKE on `Description` (escaped)
- **IsDraft**: `bool?` exact match (null = no filter)
- **IsPublished**: `bool?` exact match
- **IsDiscontinued**: `bool?` exact match

Drawer UI for the bools: `p-select` with options 全部 (null) / 是 (true) / 否 (false).

---

## Lookup Endpoints Required

| Route | Status | Returns |
|-------|--------|---------|
| `GET /api/lookups/publishStatuses` | New | `{ pkid, description }[]` ordered by `pkid` (for Course / Promotion2 FK dropdowns) |

---

## API Endpoints

| Method | Route | Notes |
|--------|-------|-------|
| `GET` | `/api/publishStatuses` | List all |
| `POST` | `/api/publishStatuses/query` | Filtered query (body: `PublishStatusQuery`) |
| `GET` | `/api/publishStatuses/{id:int}` | Get by pkid; 404 if missing |
| `POST` | `/api/publishStatuses` | Create; 201 + Location; **409** if pkid exists |
| `PUT` | `/api/publishStatuses` | Update (pkid from body); 204 / 404 |
| `DELETE` | `/api/publishStatuses/{id:int}` | 204 / 404; **409** if referenced by Course or Promotion2 |

No auth exceptions.

---

## Backend Notes

### Models

```csharp
public class PublishStatus
{
    public byte Pkid { get; set; }
    public string Description { get; set; } = string.Empty;
    public bool IsDraft { get; set; }
    public bool IsPublished { get; set; }
    public bool IsDiscontinued { get; set; }
    public int CourseCount { get; set; }      // subquery count, read-only
    public int Promotion2Count { get; set; }  // subquery count, read-only
}

public class PublishStatusRequest
{
    [Range(1, 255)] public byte Pkid { get; set; }
    [Required, StringLength(50)] public string Description { get; set; } = string.Empty;
    public bool IsDraft { get; set; }
    public bool IsPublished { get; set; }
    public bool IsDiscontinued { get; set; }
}

public class PublishStatusQuery
{
    public string? Keyword { get; set; }
    public bool? IsDraft { get; set; }
    public bool? IsPublished { get; set; }
    public bool? IsDiscontinued { get; set; }
}

public class PublishStatusLookup { public byte Pkid; public string Description; }
```

### SQL — SELECT

```sql
SELECT s.pkid AS Pkid, s.Description, s.IsDraft, s.IsPublished, s.IsDiscontinued,
       (SELECT COUNT(*) FROM dbo.Course c WHERE c.PublishStatus_pkid = s.pkid) AS CourseCount,
       (SELECT COUNT(*) FROM dbo.Promotion2 p WHERE p.PublishStatus_pkid = s.pkid) AS Promotion2Count
FROM dbo.PublishStatus s
ORDER BY s.pkid
```

### SQL — INSERT (pkid is supplied, no SCOPE_IDENTITY)

```sql
INSERT INTO dbo.PublishStatus (pkid, Description, IsDraft, IsPublished, IsDiscontinued)
VALUES (@Pkid, @Description, @IsDraft, @IsPublished, @IsDiscontinued)
```

### SQL — UPDATE

```sql
UPDATE dbo.PublishStatus
SET Description = @Description, IsDraft = @IsDraft, IsPublished = @IsPublished, IsDiscontinued = @IsDiscontinued
WHERE pkid = @Pkid
```

### SQL — DELETE

`DELETE FROM dbo.PublishStatus WHERE pkid = @pkid` — the controller checks the counts first and returns 409.

### Special Column Notes

- No `nchar`, date, or computed DB columns.
- The three flags are not mutually exclusive in the schema (existing data has exactly one true per row); not enforced.
- RowAudit: the codebase has no `RowAuditWriter` yet, so no audit logging (same as AppRole).

---

## Frontend Notes

### Routes

| Path | Component |
|------|-----------|
| `/publish-statuses` | `PublishStatusList` |
| `/publish-statuses/new` | `PublishStatusForm` |
| `/publish-statuses/:id` | `PublishStatusDetail` |
| `/publish-statuses/:id/edit` | `PublishStatusForm` |

### Angular model

```ts
export interface PublishStatus { pkid: number; description: string; isDraft: boolean; isPublished: boolean;
  isDiscontinued: boolean; courseCount: number; promotion2Count: number; }
export interface PublishStatusRequest { pkid: number; description: string; isDraft: boolean;
  isPublished: boolean; isDiscontinued: boolean; }
export interface PublishStatusQuery { keyword?: string | null; isDraft?: boolean | null;
  isPublished?: boolean | null; isDiscontinued?: boolean | null; }
export interface PublishStatusLookup { pkid: number; description: string; }
```

Service: numeric PK, so `getById(id: number)` / `delete(id: number)` (no `encodeURIComponent` needed).

### List

Columns: 主代碼, 狀態名稱, 草稿, 已上架, 已下架 (check / dash icons, centered), 課程數, 促銷活動數, 操作 (view / edit / delete).
Default sort `pkid` ASC. Filter drawer: keyword + three tri-state selects.

### Delete Confirmation Message

```
確定要刪除主代碼 <b>${item.pkid}</b>「${item.description}」？
```
If `courseCount + promotion2Count > 0`, append a warning that it is in use (API will refuse with 409).

### Session Storage Keys

| Key | Contents |
|-----|----------|
| `publish-status-list-filters` | Last query filter values |
| `publish-status-list-sort` | `{ field, order }` |
| `publish-status-list-page` | `{ first, rows }` |

No incoming query params.

### Detail

`.card` 發布狀態資料: 主代碼, 狀態名稱, three flags as 是／否 tags.
`.card` 使用狀況: 課程數, 促銷活動數.

### Form

| Field | Widget | Notes |
|---|---|---|
| pkid | `p-inputnumber` 1–255 | required; disabled in edit |
| description | `pInputText` | required, max 50, trimmed |
| isDraft / isPublished / isDiscontinued | `p-checkbox [binary]` | default false |

### Special Form Behaviors / Sub-panels

N/A

---

## Sidebar

Existing group `系統管理 Admin` → `發布狀態 PublishStatus`, icon `pi pi-flag`, route `/publish-statuses`.

---

## Tests

| Side | File | Covers |
|---|---|---|
| Backend | `CMS.API.Tests/PublishStatusesApiTests.cs` | list, keyword + bool filters, get (found / 404), create (201, 409 dup, 400 validation), update (204 / 404), delete (204 / 404 / 409 in use), lookup |
| Backend | `CMS.API.Tests/FakePublishStatusRepository.cs` | in-memory repo |
| Frontend | `publish-status.service.spec.ts` | URL / verb per method |
| Frontend | `publish-status-list.spec.ts`, `-detail.spec.ts`, `-form.spec.ts` | render, session storage, delete confirm, required fields, PK locked in edit |

---

## Files

| Action | File |
|---|---|
| New | `src/CMS.API/Models/PublishStatus.cs`, `PublishStatusRequest.cs`, `PublishStatusQuery.cs`, `PublishStatusLookup.cs` |
| New | `src/CMS.API/Repositories/IPublishStatusRepository.cs`, `PublishStatusRepository.cs` |
| New | `src/CMS.API/Controllers/PublishStatusesController.cs` |
| Modify | `src/CMS.API/Program.cs`, `Controllers/LookupsController.cs`, `Repositories/ILookupRepository.cs`, `LookupRepository.cs` |
| New | `src/CMS.API.Tests/PublishStatusesApiTests.cs`, `FakePublishStatusRepository.cs` |
| Modify | `src/CMS.API.Tests/CmsApiFactory.cs` |
| New | `src/CMS.NG/src/app/features/publish-statuses/**` (model, service, testing, list, detail, form + specs) |
| Modify | `src/CMS.NG/src/app/app.routes.ts`, `app.ts`, `core/lookup.service.ts` |
