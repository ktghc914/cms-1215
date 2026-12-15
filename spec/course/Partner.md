# Build Spec for Partner
- database schema: `.\database\course.sql` (also scripted in `promotion.sql`)

---

## Summary

`Partner` is a training partner / vendor brand (e.g. Fortinet, ISO, OffSec). Each row has its name, the
names shown on the front site's partner menu and course detail page, an app key, a display order and a logo
filename. Partner is a parent of `Course`, `Certification`, `PartnerCourseGroup` and `Promotion2`, and is
the FK target for their partner dropdowns. 66 rows today.

| Item | Detail |
|------|--------|
| Primary Key | `pkid` smallint IDENTITY |
| Foreign Keys | None |
| Required Fields | `Name`, `AppKey`, `NameOnPartnerMenu`, `NameOnCourseDetailPage`, `DisplayOrder` |
| N-N Relationships | N/A |
| Primary-Foreign Links | `Course.Partner_pkid`, `Certification.Partner_pkid`, `PartnerCourseGroup.Partner_pkid`, `Promotion2.RelatedPartner_pkid` |
| Query Filters | keyword (`Name`, `AppKey`, `NameOnPartnerMenu`, `NameOnCourseDetailPage`, `ImageFilename`) |
| Default Sort | `DisplayOrder ASC, pkid ASC` |

---

## Localization

### Chinese Table Name

- Partner: 合作廠商
- Description: 課程合作廠商／品牌資料

### Chinese Column Names

- pkid: 主代碼
- Name: 廠商名稱
- AppKey: 應用代碼
- NameOnPartnerMenu: 選單顯示名稱
- NameOnCourseDetailPage: 課程頁顯示名稱
- DisplayOrder: 顯示順序
- ImageFilename: 圖檔名稱
- CourseCount (computed): 課程數
- CertificationCount (computed): 認證數
- PartnerCourseGroupCount (computed): 課程群組數
- Promotion2Count (computed): 促銷活動數

---

## Required Fields

Required (NOT NULL):
- `Name` — nvarchar(50)
- `AppKey` — varchar(10)
- `NameOnPartnerMenu` — nvarchar(200)
- `NameOnCourseDetailPage` — nvarchar(50)
- `DisplayOrder` — int, ≥ 0 (existing data 0–9999); form default `0`

Optional (nullable):
- `ImageFilename` — varchar(50); empty input is sent as `null`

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
| Course | `Partner_pkid` | 對應課程 | 查看課程 (`pi pi-book`) | `/courses?partnerPkid={pkid}` | `partnerPkid` |
| Certification | `Partner_pkid` | 對應認證 | 查看認證 (`pi pi-verified`) | `/certifications?partnerPkid={pkid}` | `partnerPkid` |
| PartnerCourseGroup | `Partner_pkid` | 對應課程群組 | 查看課程群組 (`pi pi-sitemap`) | `/partner-course-groups?partnerPkid={pkid}` | `partnerPkid` |
| Promotion2 | `RelatedPartner_pkid` | 對應促銷活動 | 查看促銷活動 (`pi pi-megaphone`) | `/promotion2s?relatedPartnerPkid={pkid}` | `relatedPartnerPkid` |

**Course link built** (with the Course feature): detail shows a 查看課程 button next to 課程數 and the list's 課程數 cell links to the same `/courses?…` route.

**Deferred (the rest):** Certification, PartnerCourseGroup and Promotion2 don't exist yet, so the routes would hit the `**`
redirect. List and detail show **counts** instead of link buttons; add the buttons when the child features are built.

Delete is blocked (409) while any count is > 0 — none of the four FKs cascade.

---

## N-N Relationships

N/A

---

## Query Filters

- **keyword**: LIKE (escaped) on `Name`, `AppKey`, `NameOnPartnerMenu`, `NameOnCourseDetailPage`, `ImageFilename` (all short strings)
- No FK, bool or date columns, so no other filters.

---

## Lookup Endpoints Required

| Route | Status | Returns |
|-------|--------|---------|
| `GET /api/lookups/partners` | New | `{ pkid, name }[]` ordered by `DisplayOrder, Name` (for Course / Certification / PartnerCourseGroup / Promotion2 dropdowns; 66 rows → `[filter]="true"`, no virtual scroll) |

---

## API Endpoints

| Method | Route | Notes |
|--------|-------|-------|
| `GET` | `/api/partners` | List all |
| `POST` | `/api/partners/query` | Filtered query (body: `PartnerQuery`) |
| `GET` | `/api/partners/{id:int}` | Get by pkid; 404 if missing or outside smallint range |
| `POST` | `/api/partners` | Create (IDENTITY pkid); 201 + Location |
| `PUT` | `/api/partners` | Update (pkid from body); 204 / 404 |
| `DELETE` | `/api/partners/{id:int}` | 204 / 404; **409** if referenced by Course, Certification, PartnerCourseGroup or Promotion2 |

No auth exceptions.

---

## Backend Notes

### Models

```csharp
public class Partner
{
    public short Pkid { get; set; }
    public string Name { get; set; } = string.Empty;
    public string AppKey { get; set; } = string.Empty;
    public string NameOnPartnerMenu { get; set; } = string.Empty;
    public string NameOnCourseDetailPage { get; set; } = string.Empty;
    public int DisplayOrder { get; set; }
    public string? ImageFilename { get; set; }
    public int CourseCount { get; set; }              // subquery counts, read-only
    public int CertificationCount { get; set; }
    public int PartnerCourseGroupCount { get; set; }
    public int Promotion2Count { get; set; }
    public int InUseCount => CourseCount + CertificationCount + PartnerCourseGroupCount + Promotion2Count; // drives the 409
}

public class PartnerRequest
{
    public short Pkid { get; set; }                   // ignored on create (IDENTITY); key on update
    [Required, StringLength(50)]  public string Name { get; set; } = string.Empty;
    [Required, StringLength(10)]  public string AppKey { get; set; } = string.Empty;
    [Required, StringLength(200)] public string NameOnPartnerMenu { get; set; } = string.Empty;
    [Required, StringLength(50)]  public string NameOnCourseDetailPage { get; set; } = string.Empty;
    [Range(0, int.MaxValue)]      public int DisplayOrder { get; set; }
    [StringLength(50)]            public string? ImageFilename { get; set; }
}

public class PartnerQuery { public string? Keyword { get; set; } }

public class PartnerLookup { public short Pkid; public string Name; }
```

### SQL — SELECT

```sql
SELECT p.pkid AS Pkid, p.Name, p.AppKey, p.NameOnPartnerMenu, p.NameOnCourseDetailPage,
       p.DisplayOrder, p.ImageFilename,
       (SELECT COUNT(*) FROM dbo.Course c             WHERE c.Partner_pkid = p.pkid)          AS CourseCount,
       (SELECT COUNT(*) FROM dbo.Certification ce     WHERE ce.Partner_pkid = p.pkid)         AS CertificationCount,
       (SELECT COUNT(*) FROM dbo.PartnerCourseGroup g WHERE g.Partner_pkid = p.pkid)          AS PartnerCourseGroupCount,
       (SELECT COUNT(*) FROM dbo.Promotion2 pr        WHERE pr.RelatedPartner_pkid = p.pkid)  AS Promotion2Count
FROM dbo.Partner p
ORDER BY p.DisplayOrder, p.pkid
```

### SQL — INSERT

```sql
INSERT INTO dbo.Partner (Name, AppKey, NameOnPartnerMenu, NameOnCourseDetailPage, DisplayOrder, ImageFilename)
VALUES (@Name, @AppKey, @NameOnPartnerMenu, @NameOnCourseDetailPage, @DisplayOrder, @ImageFilename);
SELECT CAST(SCOPE_IDENTITY() AS smallint);
```

### SQL — UPDATE

```sql
UPDATE dbo.Partner
SET Name = @Name, AppKey = @AppKey, NameOnPartnerMenu = @NameOnPartnerMenu,
    NameOnCourseDetailPage = @NameOnCourseDetailPage, DisplayOrder = @DisplayOrder, ImageFilename = @ImageFilename
WHERE pkid = @Pkid
```

### SQL — DELETE

`DELETE FROM dbo.Partner WHERE pkid = @pkid` — the controller checks the four counts first and returns 409.

### Special Column Notes

- No `nchar`, date/time or computed DB columns.
- `AppKey` is distinct across all 66 rows today but has **no UNIQUE constraint**, so uniqueness is not enforced.
- RowAudit: the codebase has no `RowAuditWriter` / `RowAuditBadgeComponent` yet, so no audit logging (same as AppRole / PublishStatus).

---

## Frontend Notes

### Routes

| Path | Component |
|------|-----------|
| `/partners` | `PartnerList` |
| `/partners/new` | `PartnerForm` |
| `/partners/:id` | `PartnerDetail` |
| `/partners/:id/edit` | `PartnerForm` |

### Angular model

```ts
export interface Partner { pkid: number; name: string; appKey: string; nameOnPartnerMenu: string;
  nameOnCourseDetailPage: string; displayOrder: number; imageFilename: string | null;
  courseCount: number; certificationCount: number; partnerCourseGroupCount: number; promotion2Count: number;
  inUseCount: number; }
export interface PartnerRequest { pkid: number; name: string; appKey: string; nameOnPartnerMenu: string;
  nameOnCourseDetailPage: string; displayOrder: number; imageFilename: string | null; }
export interface PartnerQuery { keyword?: string | null; }
export interface PartnerLookup { pkid: number; name: string; }
```

Service: numeric PK, so `getById(id: number)` / `delete(id: number)` (no `encodeURIComponent`).

### List

Columns: 主代碼, 廠商名稱, 應用代碼, 選單顯示名稱, 顯示順序, 課程數, 認證數, 課程群組數, 促銷活動數, 操作 (view / edit / delete).
(`NameOnCourseDetailPage` and `ImageFilename` only on detail, to keep the table narrow.)
Default sort `displayOrder` ASC. Filter drawer: keyword only.

### Delete Confirmation Message

```
確定要刪除主代碼 <b>${item.pkid}</b>「${item.name}」？
```
If any count > 0, append a warning that it is in use (API will refuse with 409).

### Session Storage Keys

| Key | Contents |
|-----|----------|
| `partner-list-filters` | Last query filter values |
| `partner-list-sort` | `{ field, order }` |
| `partner-list-page` | `{ first, rows }` |

No incoming query params.

### Detail

`.card` 合作廠商資料: 主代碼, 廠商名稱, 應用代碼, 選單顯示名稱, 課程頁顯示名稱, 顯示順序, 圖檔名稱 (— when null).
`.card` 使用狀況: 課程數, 認證數, 課程群組數, 促銷活動數.

### Form

| Field | Widget | Notes |
|---|---|---|
| pkid | read-only text (edit only) | IDENTITY — hidden on add |
| name | `pInputText` | required, max 50 |
| appKey | `pInputText` | required, max 10 |
| nameOnPartnerMenu | `pInputText` | required, max 200 |
| nameOnCourseDetailPage | `pInputText` | required, max 50 |
| displayOrder | `p-inputnumber` | required, ≥ 0, default 0 |
| imageFilename | `pInputText` | optional, max 50, blank → `null` |

All strings trimmed before save. Same header-actions layout as PublishStatus (no separate sticky toolbar).

### Special Form Behaviors / Sub-panels

N/A

---

## Sidebar

New group `課程管理 Course` (icon `pi pi-book`) → `合作廠商 Partner`, icon `pi pi-briefcase`, route `/partners`.

---

## Tests

| Side | File | Covers |
|---|---|---|
| Backend | `CMS.API.Tests/PartnersApiTests.cs` | list order, keyword filter (each column), get (found / 404 / out of range), create (201 + Location, 400 validation), update (204 / 404 / 400), delete (204 / 404 / 409 in use), lookup |
| Backend | `CMS.API.Tests/FakePartnerRepository.cs` | in-memory repo |
| Frontend | `partner.service.spec.ts` | URL / verb per method |
| Frontend | `partner-list.spec.ts`, `-detail.spec.ts`, `-form.spec.ts` | render, session storage, delete confirm, required fields, null image filename, edit patch |

---

## Files

| Action | File |
|---|---|
| New | `src/CMS.API/Models/Partner.cs`, `PartnerRequest.cs`, `PartnerQuery.cs`, `PartnerLookup.cs` |
| New | `src/CMS.API/Repositories/IPartnerRepository.cs`, `PartnerRepository.cs` |
| New | `src/CMS.API/Controllers/PartnersController.cs` |
| Modify | `src/CMS.API/Program.cs`, `Controllers/LookupsController.cs`, `Repositories/ILookupRepository.cs`, `LookupRepository.cs` |
| New | `src/CMS.API.Tests/PartnersApiTests.cs`, `FakePartnerRepository.cs` |
| Modify | `src/CMS.API.Tests/CmsApiFactory.cs` |
| New | `src/CMS.NG/src/app/features/partners/**` (model, service, testing, list, detail, form + specs) |
| Modify | `src/CMS.NG/src/app/app.routes.ts`, `app.ts`, `core/lookup.service.ts` |
