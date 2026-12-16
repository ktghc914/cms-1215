# Frontend conventions (CMS.NG)

Read before changing the Angular app. Core rules are in `CLAUDE.md`; this is the detail.

## General
- Standalone components, `inject()`, signals for async state; routes bound with `withComponentInputBinding()` (`id = input<string>()`).
- No dev-server proxy: services build URLs from `environment.apiBaseUrl` (`@env/environment`). String keys go through `encodeURIComponent`.
- Feature folder `features/{table-plural}/`: `{table}.model.ts`, `{table}.service.ts`, `testing.ts` (fixtures), `{table}-list|detail|form/`.
- Lookups and label helpers in `core/lookup.service.ts`; API errors formatted with `httpErrorMessage()`; feedback via the global `p-toast`.
- Shared styles (`.page-header`, `.card`, `.field`, `.view-field`, `.required`, `.count-link`) live in `src/styles.scss` — reuse them.
- Lazy routes: `/{table-plural}`, `/new`, `/:id`, `/:id/edit` (`/new` before `/:id`). Sidebar: `navGroups` in `app.ts`.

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
- **Dates (`date` columns):** exchange `'yyyy-MM-dd'` strings via `core/date.util.ts` (`toIsoDate` / `parseIsoDate`).
  Never `toISOString()` — it converts to UTC and shifts the day for UTC+8. `[timeOnly]="true"` for `time` columns.
- No password field anywhere (the API sets the default hash).

## Detail page
- Read-only `dl` in `.card` sections; n-n as `p-chip`s; child counts with 查看… buttons once the child feature exists; 返回 / 編輯 actions.

## Specs
- Service spec with `HttpTestingController` (URL, verb, `encodeURIComponent` on string keys).
- Component specs with spy services plus `providePrimeNG()` and `provideNoopAnimations()`.
- **`p-table` sorts its `[value]` in place** — give it `structuredClone(FIXTURE)` or shared fixtures get reordered across tests.

## Auth (`core/auth/`)
- `/login` is the only public route; everything else sits under one `''` parent with `canActivate` + `canActivateChild: [authGuard]`
  (no / expired token → `/login?returnUrl=…`). New feature routes go inside `appRoutes`, never beside `login`.
- `AuthService` keeps `{ userId, userName, accessToken }` in **session storage** (`cms-auth-profile`); roles come from the
  token's `role` claim (string or array). Logout / 401 → `sessionStorage.clear()` + `/login`.
- `authInterceptor` adds `Authorization: Bearer` only to `environment.apiBaseUrl` requests (never to the login call),
  and handles 401 globally — components don't.
- Role-gated sidebar groups: set `requiredRole` on the `NavGroup` (e.g. Admin). This only hides the menu; it is not access control.
- Specs: `core/auth/testing.ts` `signIn({ role })` puts a profile in session storage before the service is created.
- **My Profile** (`/profile`, `core/auth/profile/`): linked from the topbar UserName (`UserMenu`). UserId and roles are
  display-only (roles from `GET /api/Auth/profile`); `AuthService.updateUserName()` PUTs `{ userName }` and on success
  updates the `cms-auth-profile` session entry + `userName` signal (token kept).
- **Change password** (`core/auth/change-password/`, embedded below the My Profile form as its own `<form>`):
  current / new / confirm as `type="password"` inputs, untrimmed. Client rules in `core/auth/password-policy.ts`
  mirror the API's `PasswordPolicy` (keep them in sync). A 400 with `errors.CurrentPassword` flags that field;
  the toast shows the API `title`. Success clears the form; the session and token are kept.
- **Reset password to default** (AppUser edit form, Admin only): button shown when `isEdit() && auth.isAdmin()`;
  `ConfirmationService` first, then `AppUserService.resetPassword(userId)` POSTs `{ userId }` only. Hiding the button
  is cosmetic — the API enforces the Admin role (403).
