# Build Spec for Course
- database schema: `.\database\course.sql`

---

## Summary

`Course` is the central training-course record: titles and codes, the owning Partner, an optional CourseGroup
(series), a PublishStatus plus on/off-shelf dates, hours / price / learning credit, and eight long-text content
fields. It has two pure n-n junctions (`CourseInCertification`, `CourseJobCategories`) and three child entities
(`CourseFAQ`, `CourseRelatedLink`, `HotCourse`). 1,084 rows today.

| Item | Detail |
|------|--------|
| Primary Key | `pkid` int IDENTITY |
| Foreign Keys | `Partner_pkid` → Partner (smallint), `CourseGroup_pkid` → CourseGroup (smallint, **nullable**), `PublishStatus_pkid` → PublishStatus (tinyint) |
| Required Fields | Title, CourseId, ProdCourseId, FriendlyUrl, DisplayOrder, Partner_pkid, PublishStatus_pkid, ScheduleOn, ScheduleOff, Hour, ListPrice, LearningCredit, CanRepeat |
| N-N Relationships | `CourseInCertification` → Certification; `CourseJobCategories` → JobCategory |
| Primary-Foreign Links | CourseFAQ, CourseRelatedLink, HotCourse (`Course_pkid`) — counts only (features not built) |
| Query Filters | keyword; Partner / CourseGroup / PublishStatus / Certification / JobCategory dropdowns; CanRepeat tri-state; ScheduleOn and ScheduleOff date ranges |
| Default Sort | `DisplayOrder ASC, pkid DESC` |

---

## Localization

### Chinese Table Name

- Course: 課程
- Description: 訓練課程主資料

### Chinese Column Names

- pkid: 主代碼
- Title: 課程名稱
- OfficialTitle: 官方課程名稱
- CourseId: 簡介代碼
- ProdCourseId: 科目代碼
- FriendlyUrl: 友善網址
- DisplayOrder: 顯示順序
- Partner_pkid: 原廠
- CourseGroup_pkid: 課程群組
- PublishStatus_pkid: 上架狀態
- ScheduleOn: 上架日期
- ScheduleOff: 下架日期
- Hour: 時數
- ListPrice: 定價
- LearningCredit: 點數
- Material: 教材
- Objective: 課程目標
- Target: 適合對象
- Prerequisites: 先備知識
- Outline: 課程大綱
- TowardCertOrExam: 對應認證／考試
- Note: 備註
- OtherInfo: 其他資訊
- CanRepeat: 允許重聽
- CertificationPkids (n-n): 對應認證
- JobCategoryPkids (n-n): 職務類別
- FaqCount / RelatedLinkCount / HotCourseCount (computed): 課程問答數 / 相關連結數 / 熱門課程數

---

## Required Fields

Required (NOT NULL):
- `Title` nvarchar(200), `CourseId` varchar(50), `ProdCourseId` varchar(50), `FriendlyUrl` nvarchar(100)
- `DisplayOrder` int, `Partner_pkid` smallint, `PublishStatus_pkid` tinyint
- `ScheduleOn` date, `ScheduleOff` date
- `Hour` smallint (default 0), `ListPrice` decimal(9,0) (default 0), `LearningCredit` decimal(9,1) (default 0)
- `CanRepeat` bit (default 0)

Optional (nullable):
- `OfficialTitle` nvarchar(300), `CourseGroup_pkid` smallint
- `Material` nvarchar(500), `Target` nvarchar(500)
- `Objective`, `Prerequisites`, `Note`, `OtherInfo` nvarchar(4000)
- `Outline`, `TowardCertOrExam` nvarchar(max)

Extra rule: `ScheduleOff >= ScheduleOn` (400 otherwise).

---

## Foreign Keys

- **Partner_pkid** → `Partner.pkid` (required). Label `Name`, order `DisplayOrder, Name` (existing lookup). 66 rows → `[filter]`.
- **CourseGroup_pkid** → `CourseGroup.pkid` (**nullable**). Label `Description`, order `Description, pkid`
  (existing lookup). ~215 rows → `[filter]` + virtual scroll. Form dropdown has `[showClear]="true"`; null shown as「—」.
- **PublishStatus_pkid** → `PublishStatus.pkid` (required). Label `Description`, order `pkid` (existing lookup).

The list shows the labels by **JOINing** (`Partner.Name`, `CourseGroup.Description`, `PublishStatus.Description`),
returned as nav objects (`partner`, `courseGroup`, `publishStatus`) via Dapper multi-map. `CourseGroup` uses
`LEFT JOIN`. No FK column typos.

---

## Foreign-Primary Links

All three targets exist, so FK labels are links in list and detail:
- `partner.name` → `/partners/{partnerPkid}`
- `courseGroup.description` → `/course-groups/{courseGroupPkid}` (only when not null)
- `publishStatus.description` → `/publish-statuses/{publishStatusPkid}`

---

## Primary-Foreign Links

| Child table | FK column | Column header | Target route | Status |
|---|---|---|---|---|
| CourseFAQ | `Course_pkid` | 對應課程問答 | `/course-faqs?coursePkid={pkid}` | Deferred |
| CourseRelatedLink | `Course_pkid` | 對應相關連結 | `/course-related-links?coursePkid={pkid}` | Deferred |
| HotCourse | `Course_pkid` | 對應熱門課程 | `/hot-courses?coursePkid={pkid}` | Deferred |

**Deferred:** none of the three features exist, so list and detail show **counts** only (list: one compact
「關聯資料」column; detail: a 使用狀況 card). Add link buttons when those features are built.
Delete returns **409** while any of the three counts > 0 (FKs don't cascade).
(`CourseRecomm` links by `CourseId` string with no FK constraint — out of scope.)

### Now that Course exists — reverse links on earlier features

Partner, CourseGroup and PublishStatus specs deferred a 查看課程 (`pi pi-book`) link to this feature. Add it now:
- Detail pages: 查看課程 button next to 課程數 → `/courses?partnerPkid=` / `?courseGroupPkid=` / `?publishStatusPkid=`.
- List pages: the 課程數 cell becomes a link to the same route.
- The Course list accepts those three query params: they **replace** the saved filters (other filters cleared).

---

## N-N Relationships

Both are pure junctions (composite PK of the two FKs, nothing else).

| Junction | Columns | Related entity | Lookup | Request field |
|---|---|---|---|---|
| `CourseInCertification` | `Course_pkid`, `Certification_pkid` int | Certification (39 rows) | `GET /api/lookups/certifications` → `{ pkid, title }`, `RTRIM(Title)` (nchar(100), nullable → `''`), order by Title | `CertificationPkids: List<int>` |
| `CourseJobCategories` | `Course_pkid`, `JobCategory_pkid` smallint | JobCategory (18 rows) | `GET /api/lookups/jobCategories` → `{ pkid, description }`, order by Description | `JobCategoryPkids: List<short>` |

- **List**: not shown (keeps the list query lean). **Detail**: `p-chip`s of the labels (loaded by get-by-id).
- **Form**: `p-multiselect display="chip" [maxSelectedLabels]="9999" [filter]` (both ≥ 10 options), chips wrap.
- **Write**: inside the same transaction as the Course INSERT / UPDATE:
  1. `DELETE FROM dbo.CourseInCertification WHERE Course_pkid = @Pkid`
  2. `INSERT ... VALUES (@CoursePkid, @CertificationPkid)` for each distinct id (same for JobCategories).
- **Delete Course**: delete both junctions' rows then the Course, one transaction (after the 409 child check).
- Only lookups are built for Certification / JobCategory — no CRUD pages, no links to them.

---

## Query Filters

- **keyword**: escaped LIKE on `Title`, `OfficialTitle`, `CourseId`, `ProdCourseId`, `FriendlyUrl`
  (no long-text columns).
- **partnerPkid** (`short?`), **courseGroupPkid** (`short?`), **publishStatusPkid** (`byte?`): exact match.
- **certificationPkid** (`int?`), **jobCategoryPkid** (`short?`): `EXISTS` on the junction.
- **canRepeat** (`bool?`): tri-state select (全部 / 是 / 否).
- **scheduleOnFrom / scheduleOnTo**, **scheduleOffFrom / scheduleOffTo** (`DateOnly?`, inclusive).
  Exchanged as `'yyyy-MM-dd'` strings (System.Text.Json's native `DateOnly` format).

---

## Lookup Endpoints Required

| Route | Status | Returns |
|-------|--------|---------|
| `GET /api/lookups/partners` | Exists | `{ pkid, name }[]` |
| `GET /api/lookups/courseGroups` | Exists | `{ pkid, description }[]` |
| `GET /api/lookups/publishStatuses` | Exists | `{ pkid, description }[]` |
| `GET /api/lookups/certifications` | **New** | `{ pkid, title }[]`, `RTRIM(Title)`, ordered by Title, pkid |
| `GET /api/lookups/jobCategories` | **New** | `{ pkid, description }[]`, ordered by Description, pkid |

Lookup shapes follow the existing endpoints (column name, not `label`); the frontend maps to `{ pkid, label }`.

---

## API Endpoints

| Method | Route | Notes |
|--------|-------|-------|
| `GET` | `/api/courses` | List columns only, default sort |
| `POST` | `/api/courses/query` | Filtered (body: `CourseQuery`) |
| `GET` | `/api/courses/{id:int}` | Full record incl. long text, n-n lists, child counts; 404 |
| `POST` | `/api/courses` | Create; 201 + Location; 400 on validation (incl. ScheduleOff < ScheduleOn) |
| `PUT` | `/api/courses` | Update (pkid in body); 204 / 404 / 400 |
| `DELETE` | `/api/courses/{id:int}` | 204 / 404; **409** while FAQ / RelatedLink / HotCourse rows exist |

No auth exceptions. No copy endpoint (not requested).

---

## Backend Notes

### Models

```csharp
public class Course   // response
{
    public int Pkid; public int DisplayOrder; public string CourseId; public string ProdCourseId; public string Title;
    public short PartnerPkid; public short? CourseGroupPkid; public byte PublishStatusPkid;
    public DateOnly ScheduleOn; public DateOnly ScheduleOff;
    public short Hour; public decimal ListPrice; public decimal LearningCredit; public bool CanRepeat;
    public int FaqCount; public int RelatedLinkCount; public int HotCourseCount;
    public int InUseCount => FaqCount + RelatedLinkCount + HotCourseCount;
    public PartnerLookup? Partner; public CourseGroupLookup? CourseGroup; public PublishStatusLookup? PublishStatus;

    // get-by-id only (null in list results):
    public string? OfficialTitle; public string? FriendlyUrl;
    public string? Material, Objective, Target, Prerequisites, Outline, TowardCertOrExam, Note, OtherInfo;
    public List<CertificationLookup>? Certifications; public List<JobCategoryLookup>? JobCategories;
}

public class CourseRequest : IValidatableObject   // write
{
    public int Pkid;                                       // ignored on create
    [Required, StringLength(200)] Title; [StringLength(300)] OfficialTitle?;
    [Required, StringLength(50)] CourseId; [Required, StringLength(50)] ProdCourseId;
    [Required, StringLength(100)] FriendlyUrl;
    int DisplayOrder;
    [Range(1, short.MaxValue)] short PartnerPkid; short? CourseGroupPkid; [Range(1, 255)] byte PublishStatusPkid;
    [Required] DateOnly? ScheduleOn; [Required] DateOnly? ScheduleOff;   // nullable so a missing date is a 400
    [Range(0, short.MaxValue)] short Hour;
    [Range(0, 999999999)] decimal ListPrice;               // decimal(9,0): whole numbers
    [Range(0, 99999999.9)] decimal LearningCredit;         // decimal(9,1): one decimal place
    bool CanRepeat;
    [StringLength(500)] Material?, Target?; [StringLength(4000)] Objective?, Prerequisites?, Note?, OtherInfo?;
    Outline?, TowardCertOrExam?;                           // nvarchar(max)
    List<int> CertificationPkids = []; List<short> JobCategoryPkids = [];
    // Validate(): ScheduleOff >= ScheduleOn; ListPrice integral; LearningCredit has ≤ 1 decimal.
}

public class CourseQuery { Keyword?; PartnerPkid?; CourseGroupPkid?; PublishStatusPkid?; CertificationPkid?;
    JobCategoryPkid?; CanRepeat?; ScheduleOnFrom?; ScheduleOnTo?; ScheduleOffFrom?; ScheduleOffTo?; }

public class CertificationLookup { int Pkid; string Title; }
public class JobCategoryLookup  { short Pkid; string Description; }
```

The controller trims strings and turns blank optional text into `null`.
`CourseId` has no UNIQUE constraint in the schema, so uniqueness is **not** enforced (all 1,084 are distinct today).

### SQL — SELECT (list / query)

```sql
SELECT c.pkid AS Pkid, c.DisplayOrder, c.CourseId, c.ProdCourseId, c.Title,
       c.Partner_pkid AS PartnerPkid, c.CourseGroup_pkid AS CourseGroupPkid, c.PublishStatus_pkid AS PublishStatusPkid,
       c.ScheduleOn, c.ScheduleOff, c.Hour, c.ListPrice, c.LearningCredit, c.CanRepeat,
       (SELECT COUNT(*) FROM dbo.CourseFAQ f         WHERE f.Course_pkid = c.pkid) AS FaqCount,
       (SELECT COUNT(*) FROM dbo.CourseRelatedLink l WHERE l.Course_pkid = c.pkid) AS RelatedLinkCount,
       (SELECT COUNT(*) FROM dbo.HotCourse h         WHERE h.Course_pkid = c.pkid) AS HotCourseCount,
       p.pkid AS Pkid, p.Name,
       g.pkid AS Pkid, g.Description,
       s.pkid AS Pkid, s.Description
FROM dbo.Course c
JOIN dbo.Partner p        ON p.pkid = c.Partner_pkid
LEFT JOIN dbo.CourseGroup g ON g.pkid = c.CourseGroup_pkid
JOIN dbo.PublishStatus s  ON s.pkid = c.PublishStatus_pkid
ORDER BY c.DisplayOrder, c.pkid DESC
```
Multi-map `<Course, PartnerLookup, CourseGroupLookup, PublishStatusLookup>`, `splitOn: "Pkid,Pkid,Pkid"`
(a null CourseGroup maps to `null`).

**Get-by-id** adds `c.OfficialTitle, c.FriendlyUrl, c.Material, c.Objective, c.Target, c.Prerequisites, c.Outline,
c.TowardCertOrExam, c.Note, c.OtherInfo`, then two queries on the same connection:
```sql
SELECT ce.pkid AS Pkid, ISNULL(RTRIM(ce.Title), '') AS Title FROM dbo.CourseInCertification ci
JOIN dbo.Certification ce ON ce.pkid = ci.Certification_pkid WHERE ci.Course_pkid = @pkid ORDER BY Title;
SELECT j.pkid AS Pkid, j.Description FROM dbo.CourseJobCategories cj
JOIN dbo.JobCategory j ON j.pkid = cj.JobCategory_pkid WHERE cj.Course_pkid = @pkid ORDER BY j.Description;
```

### SQL — INSERT

```sql
INSERT INTO dbo.Course (Title, OfficialTitle, CourseId, ProdCourseId, FriendlyUrl, DisplayOrder,
    Partner_pkid, CourseGroup_pkid, PublishStatus_pkid, ScheduleOn, ScheduleOff, Hour, ListPrice,
    LearningCredit, Material, Objective, Target, Prerequisites, Outline, TowardCertOrExam, Note, OtherInfo, CanRepeat)
VALUES (@Title, @OfficialTitle, @CourseId, @ProdCourseId, @FriendlyUrl, @DisplayOrder,
    @PartnerPkid, @CourseGroupPkid, @PublishStatusPkid, @ScheduleOn, @ScheduleOff, @Hour, @ListPrice,
    @LearningCredit, @Material, @Objective, @Target, @Prerequisites, @Outline, @TowardCertOrExam, @Note, @OtherInfo, @CanRepeat);
SELECT CAST(SCOPE_IDENTITY() AS int);
```
then n-n sync, all in one transaction.

### SQL — UPDATE

Same column list as `SET col = @Prop ... WHERE pkid = @Pkid`; 0 rows → rollback + 404; then n-n sync; commit.

### SQL — DELETE

Controller: get-by-id → 404; `InUseCount > 0` → 409. Repository, one transaction:
```sql
DELETE FROM dbo.CourseInCertification WHERE Course_pkid = @pkid;
DELETE FROM dbo.CourseJobCategories   WHERE Course_pkid = @pkid;
DELETE FROM dbo.Course WHERE pkid = @pkid;
```

### Special Column Notes

- `Certification.Title` is `nchar(100)` and nullable → `ISNULL(RTRIM(Title), '')`.
- `ScheduleOn` / `ScheduleOff` are `date` → `DateOnly` (handler already registered). `DateOnly?` parameters in the
  query DTO need an explicit `DbType.Date` (`DynamicParameters.Add(..., DbType.Date)`).
- Large-text fields are never selected by list / query.
- RowAudit: no `RowAuditWriter` / `RowAuditBadgeComponent` in the codebase yet → no audit logging (same as Partner).

---

## Frontend Notes

### Routes

| Path | Component |
|------|-----------|
| `/courses` | `CourseList` (query params `partnerPkid`, `courseGroupPkid`, `publishStatusPkid`) |
| `/courses/new` | `CourseForm` |
| `/courses/:id` | `CourseDetail` |
| `/courses/:id/edit` | `CourseForm` |

### Angular model

```ts
export interface Course { pkid; displayOrder; courseId; prodCourseId; title;
  partnerPkid; courseGroupPkid: number | null; publishStatusPkid;
  scheduleOn: string; scheduleOff: string;   // 'yyyy-MM-dd'
  hour; listPrice; learningCredit; canRepeat: boolean;
  faqCount; relatedLinkCount; hotCourseCount; inUseCount;
  partner: PartnerLookup | null; courseGroup: CourseGroupLookup | null; publishStatus: PublishStatusLookup | null;
  officialTitle?; friendlyUrl?; material?; objective?; target?; prerequisites?; outline?; towardCertOrExam?;
  note?; otherInfo?; certifications?: CertificationLookup[] | null; jobCategories?: JobCategoryLookup[] | null; }
export interface CourseRequest { ...writable fields; scheduleOn: string; scheduleOff: string;
  certificationPkids: number[]; jobCategoryPkids: number[]; }
export interface CourseQuery { keyword; partnerPkid; courseGroupPkid; publishStatusPkid; certificationPkid;
  jobCategoryPkid; canRepeat; scheduleOnFrom; scheduleOnTo; scheduleOffFrom; scheduleOffTo; }  // dates as strings
```

### Date Handling

New `core/date.util.ts`: `toIsoDate(Date)` (local components, never `toISOString`), `parseIsoDate('yyyy-MM-dd')`
→ local-midnight `Date`, `addYears`. Used by the form and the filter drawer. Dates display as-is (`yyyy-MM-dd`).

### List

Columns (all sortable): 主代碼, 顯示順序, 簡介代碼, 科目代碼, 課程名稱, 原廠 (link), 課程群組 (link / —),
上架狀態 (link), 上架日期, 下架日期, 時數, 定價 (`number:'1.0-0'`), 點數 (`number:'1.1-1'`),
允許重聽 (check icon), 關聯資料 (FAQ / 連結 / 熱門 counts, 「—」 when all 0), 操作.
Sort fields for nav columns: `partner.name`, `courseGroup.description`, `publishStatus.description`.
Default sort `displayOrder` ASC (server order already adds `pkid DESC` tiebreak).

Filter drawer: 關鍵字; 原廠, 課程群組, 上架狀態, 對應認證, 職務類別 (`p-select`, `appendTo="body"`, `[showClear]`,
filter at ≥10, virtual scroll at ≥100); 允許重聽 (全部 / 是 / 否); 上架日期 起–迄; 下架日期 起–迄 (`p-datepicker`
`dateFormat="yy-mm-dd"`, stored in the filter as `'yyyy-MM-dd'`).

### Delete Confirmation Message

```
確定要刪除主代碼 <b>${c.pkid}</b>「${c.title}」？
```
If `inUseCount > 0`, append 「仍有課程問答 n 筆、相關連結 n 筆、熱門課程 n 筆使用中，將無法刪除。」.
Otherwise append that its 認證 / 職務類別 associations are removed too.

### Session Storage Keys

| Key | Contents |
|-----|----------|
| `course-list-filters` | Last query filter values |
| `course-list-sort` | `{ field, order }` |
| `course-list-page` | `{ first, rows }` |

Incoming `partnerPkid` / `courseGroupPkid` / `publishStatusPkid` query params override the saved filters.

### Detail

Cards: 課程資料 (pkid, codes, titles, friendly URL, FK links, display order), 上架與價格 (dates, hour, price, credit,
can-repeat), 課程內容 (8 long-text fields, `white-space: pre-wrap`, 「—」 when empty), 對應認證 / 職務類別 (chips),
使用狀況 (three counts).

### Form

| Field | Widget | Notes |
|---|---|---|
| pkid | read-only text (edit only) | IDENTITY |
| title | `pInputText` | required, max 200 |
| officialTitle | `pInputText` | max 300 |
| courseId / prodCourseId | `pInputText` | required, max 50 |
| friendlyUrl | `pInputText` | required, max 100 |
| displayOrder | `p-inputnumber` | required, default 0 |
| partnerPkid | `p-select` `[filter]` | required |
| courseGroupPkid | `p-select` `[filter]` virtual scroll, `[showClear]="true"` | optional |
| publishStatusPkid | `p-select` | required |
| scheduleOn / scheduleOff | `p-datepicker` `dateFormat="yy-mm-dd"` | required; off ≥ on (group validator) |
| hour | `p-inputnumber` 0–32767 | required, default 0 |
| listPrice | `p-inputnumber` 0 decimals | required, default 0 |
| learningCredit | `p-inputnumber` 1 decimal | required, default 0 |
| canRepeat | `p-checkbox [binary]` | default false |
| certificationPkids / jobCategoryPkids | `p-multiselect display="chip"` | optional |
| material, target, objective, prerequisites, note, otherInfo, outline, towardCertOrExam | `textarea pTextarea` | optional; max 500 / 4000 / none |

Special behavior: in add mode, ScheduleOn defaults to today and ScheduleOff to ScheduleOn + 10 years; changing
ScheduleOn moves ScheduleOff to +10 years **until the user edits ScheduleOff** (`{ emitEvent: false }`). In edit mode
the loaded ScheduleOff is kept (marked dirty after patch).
Lookups + record load with one `forkJoin`. Strings trimmed; blank optional text sent as `null`.
Header actions as in other forms (取消 / 儲存).

### Sub-panels

N/A (child features not built).

---

## Sidebar

Existing group `課程管理 Course` → `課程 Course`, icon `pi pi-book`, route `/courses` (first item in the group).

---

## Tests

| Side | File | Covers |
|---|---|---|
| Backend | `CMS.API.Tests/CoursesApiTests.cs` | list order + nav objects, list omits long text, each filter (keyword incl. LIKE literal, FKs, n-n, canRepeat, date ranges), get (found w/ long text + n-n / 404), create (201 + Location, trim/null, n-n saved, 400s incl. ScheduleOff < ScheduleOn and missing dates), update (204 + n-n replaced / 404 / 400), delete (204 + junction rows removed / 404 / 409 per child), lookups |
| Backend | `CMS.API.Tests/FakeCourseRepository.cs` | in-memory repo incl. junctions |
| Frontend | `course.service.spec.ts` | URL / verb per method; new lookup URLs |
| Frontend | `core/date.util.spec.ts` | local-date formatting / parsing |
| Frontend | `course-list.spec.ts`, `-detail.spec.ts`, `-form.spec.ts` | render, nav labels, filters + session storage + query-param override, delete confirm, required fields, date round-trip, n-n patch / submit, ScheduleOff auto-default |
| Frontend | partner / course-group / publish-status detail specs | 查看課程 link targets |

---

## Files

| Action | File |
|---|---|
| New | `src/CMS.API/Models/Course.cs`, `CourseRequest.cs`, `CourseQuery.cs`, `CertificationLookup.cs`, `JobCategoryLookup.cs` |
| New | `src/CMS.API/Repositories/ICourseRepository.cs`, `CourseRepository.cs` |
| New | `src/CMS.API/Controllers/CoursesController.cs` |
| Modify | `src/CMS.API/Program.cs`, `Controllers/LookupsController.cs`, `Repositories/ILookupRepository.cs`, `LookupRepository.cs` |
| New | `src/CMS.API.Tests/CoursesApiTests.cs`, `FakeCourseRepository.cs` |
| Modify | `src/CMS.API.Tests/CmsApiFactory.cs` |
| New | `src/CMS.NG/src/app/core/date.util.ts` (+ spec) |
| New | `src/CMS.NG/src/app/features/courses/**` (model, service, testing, list, detail, form + specs) |
| Modify | `src/CMS.NG/src/app/app.routes.ts`, `app.ts`, `core/lookup.service.ts` |
| Modify | partner / course-group / publish-status list + detail (查看課程 links) and their detail specs |
| Modify | `spec/course/Partner.md`, `spec/course/CourseGroup.md`, `spec/admin/PublishStatus.md` (Course link no longer deferred) |
