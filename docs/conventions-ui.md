# Frontend conventions (CMS.NG)

Read before changing the Angular app. Core rules are in `CLAUDE.md`; this is the detail.

## General
- Standalone components, `inject()`, signals for async state; routes bound with `withComponentInputBinding()` (`id = input<string>()`).
- No dev-server proxy: services build URLs from `environment.apiBaseUrl` (`@env/environment`). String keys go through `encodeURIComponent`.
- Feature folder `features/{table-plural}/`: `{table}.model.ts`, `{table}.service.ts`, `testing.ts` (fixtures), `{table}-list|detail|form/`.
- Lookups and label helpers in `core/lookup.service.ts`; feedback via the global `p-toast`.
- **API errors:** page handlers call `toastHttpError(this.messages, '儲存失敗', err)` (`core/http-error.ts`). It skips 5xx, which
  `authInterceptor` toasts once (系統錯誤 + the API's safe `title`); 0 / 4xx toast on the page (401 also signs out).
- Shared styles (`.page-header`, `.card`, `.field`, `.view-field`, `.required`, `.count-link`) live in `src/styles.scss` — reuse them.
- Lazy routes: `/{table-plural}`, `/new`, `/:id`, `/:id/edit` (`/new` before `/:id`). Sidebar: a `MenuItem` row in `database\menu.sql` (see Auth below).

## List page
- Header card (title + subtitle, 搜尋條件 + 新增), `p-table` with top paginator (`{first}–{last} 筆，共 {totalRecords} 筆`, 20 rows),
  sortable columns, view / edit / delete row actions, delete via `ConfirmationService` (message names the PK and label).
- Filters in a right `p-drawer`. Session storage keys `{table}-list-filters`, `-sort`, `-page`.
- `p-select` in the drawer: `appendTo="body"`, `[filter]` at 10+ options, `[virtualScroll]="true" [virtualScrollItemSize]="43"` at 100+ (same for `p-multiselect`).
- Child counts link to the child list with the parent as a query param (e.g. `/courses?partnerPkid=`); the child list reads it as an `input()`.

## Form page
- One component for add + edit, Reactive Forms, `forkJoin` lookups (+ record in edit) on init.
- PK control: hidden for IDENTITY keys, disabled in edit for string / user-entered keys. Trim strings; send `null` for empty optional text.
- Nullable FK → `p-select` with `[showClear]="true"`.
- n-n → `p-multiselect display="chip" [maxSelectedLabels]="9999"`, chips wrapped via `::ng-deep`.
- Long text → textarea.
- **異動紀錄 badge:** `<app-row-audit-badge tableName="{Table}" [pkid]="…" />` right after the `<h1>`, edit mode only (`auditPkid`).
  pkid is the identity `pkid` the API audits — for string-PK tables take it from the loaded record.
- **Dates (`date` columns):** exchange `'yyyy-MM-dd'` strings via `core/date.util.ts` (`toIsoDate` / `parseIsoDate`).
  Never `toISOString()` — it converts to UTC and shifts the day for UTC+8. `[timeOnly]="true"` for `time` columns.

## Detail page
- Read-only `dl` in `.card` sections; n-n as `p-chip`s; child counts with 查看… buttons once the child feature exists; 返回 / 編輯 actions.
- 異動紀錄 badge (`core/row-audit`) after the `<h1>`, inside `@if (record(); as r)`. Page specs add `provideRowAuditStub()`.

## Specs
- Service spec with `HttpTestingController` (URL, verb, `encodeURIComponent` on string keys).
- Component specs with spy services plus `providePrimeNG()` and `provideNoopAnimations()`.
- **`p-table` sorts its `[value]` in place** — give it `structuredClone(FIXTURE)` or shared fixtures get reordered across tests.

## Auth
- `/login` is the only public route, with one exception: top-level `change-password-required` (guarded by `forcedChangeGuard`, outside the authGuard parent so a restricted session can reach it). Everything else sits under one `''` parent with `canActivate` + `canActivateChild: [authGuard]`.
  New feature routes go inside `appRoutes`, never beside `login`. Components don't handle 401 (`authInterceptor` does).
- Sidebar + breadcrumb come from `core/menu/MenuService` (`GET /api/menu/mine`, filtered by role on the server, in memory only,
  refetched on start / login, cleared on logout). Features that write the menu call `reload()` after a save / delete.
  Hiding is not access control.
  Specs of anything that injects MenuService (today only the shell): `provideMenuStub(tree)` from `core/menu/testing.ts`.
- Specs: `core/auth/testing.ts` `signIn({ role })` before the service is created.
- Session, interceptor, My Profile and password screens: [auth.md](auth.md).

## Code quality (SonarQube — table scope, S9383, S2871, S6853)
- Every `<th>` carries `scope="col"`.
- Unawaited promises are marked `void`: `void this.router.navigate(...)` (await only when the next line depends on it).
- String sorts pass an explicit compare function; to keep the default order use `(a, b) => (a < b ? -1 : a > b ? 1 : 0)`.
- A `<label>` is tied to a control (`for` + `id`); a read-only value uses `<output id>` rather than a bare `<p>`.
- Prefer `Number.isNaN`; avoid regexes with overlapping adjacent quantifiers (`X+\.X+`) — use an unambiguous form.
