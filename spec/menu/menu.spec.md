https://github.com/ktghc914/cms-1215/issues/1

# Dynamic menu: role-based sidebar, Menu editor, Menu authorization

## Problem Statement

The CMS sidebar is hard-coded in the Angular app. Every change to it (a new feature page, a relabel, a new icon, a new order) needs a code change and a deployment. Who sees what is equally rigid: the only rule is "the 系統管理 Admin group is hidden unless you hold the `Admin` role". An administrator has no way to decide that a particular AppRole should or should not see a particular page. Hiding is also purely cosmetic today: a `User` who types a URL that isn't in their sidebar still reaches the page.

## Solution

The sidebar is driven by data in the database.

- Administrators maintain the menu tree (groups and the items inside them, with 繁中 and English labels, a route, an icon, a sort order and an on/off switch) on two standard CRUD screens: **選單群組 MenuGroup** and **選單項目 MenuItem**.
- On a **選單權限 MenuAuthorization** screen they pick an AppRole and tick which menu items that role can see.
- After login, the app fetches the signed-in user's menu, already filtered by their roles, and builds the sidebar and breadcrumb from it.
- A route guard built from the same data turns users away from pages that aren't in their menu.
- The `Admin` role always sees every item, so administrators can never lock themselves out of the menu screens.

## User Stories

### Signed-in user: sidebar and navigation

1. As a signed-in user, I want the sidebar to show only the menu items my roles grant me, so that I'm not shown pages I'm not meant to use.
2. As a signed-in user with several roles, I want to see every item granted to any of my roles, so that my access is the union of my roles.
3. As a signed-in user, I want a group to appear only when it holds at least one item I can see, so that I never see empty groups.
4. As a signed-in user, I want groups and items in the administrator's sort order, so that the menu is arranged the same way for everyone.
5. As a signed-in user, I want each label shown as `中文 English`, so that the sidebar keeps its current bilingual style.
6. As a signed-in user, I want each group and item to show its configured PrimeIcons icon, so that the menu stays easy to scan.
7. As a signed-in user, I want the breadcrumb to use the same labels as the sidebar, including the 新增 / 檢視 / 編輯 sub-page crumb, so that the breadcrumb and menu always agree.
8. As a signed-in user, I want menu and grant changes to apply when I refresh the page or sign in again, so that I pick up an administrator's changes without clearing anything.
9. As a signed-in user, I want the menu re-fetched on every app start, including a page refresh, rather than kept in browser storage, so that I never see an out-of-date menu.
10. As a signed-in user, I want to be sent to the first item of my menu when I open the site root, so that I land on a page I can actually use.
11. As a signed-in user whose roles grant no items, I want to land on My Profile, so that I still reach a working page instead of an error.
12. As a signed-in user, I want My Profile always reachable, whatever my grants, so that I can always change my name and password.
13. As a signed-in user, I want typing or bookmarking a URL that isn't in my menu to send me to my landing page with a `無權限 No permission` warning, so that the menu is the boundary of what I can open in the UI.
14. As a signed-in user, I want sub-pages of a granted item (new, view, edit) to be allowed, so that being granted a list page lets me use the whole feature.
15. As a signed-in user, I want an item that has been switched off to drop out of my sidebar and stop my access to its pages, so that switching off is an immediate way to withdraw a page.
16. As a signed-in user, I want every item in a switched-off group to disappear, so that a whole area can be hidden at once.
17. As a signed-in user, if my menu can't be loaded, I want an empty sidebar with the usual 系統錯誤 toast, so that I know something went wrong instead of seeing a stale or made-up menu.
18. As a signed-in user, I want the route guard to wait for my menu to load before deciding, so that a page refresh on a granted page doesn't bounce me away.

### Administrator: access

19. As an administrator, I want to see every active item without needing any grants, so that I can never lose access to the admin screens.
20. As an administrator, I want to open any page by URL, including switched-off items, so that I can check a page before switching it back on.
21. As an administrator, I want to land on the first item of the full menu when I open the site root, so that my landing page follows the menu order too.
22. As an administrator, I want my own sidebar to refresh right after I save or delete a group, an item or a role's grants, so that I can see the effect of my change straight away.

### Administrator: MenuGroup

23. As an administrator, I want a 選單群組 MenuGroup list, so that I can see all groups with their labels, icon, sort order, active state and item count.
24. As an administrator, I want to create a group with an id, a 繁中 label, an English label, an icon, a sort order and an active flag, so that I can add a new area to the sidebar.
25. As an administrator, I want the group id locked once the group is created, so that items and seed scripts that reference it never break.
26. As an administrator, I want to edit a group's labels, icon, sort order and active flag, so that I can rename, reorder, restyle or hide it.
27. As an administrator, I want the group detail page to list the group's items, so that I can see what it contains.
28. As an administrator, I want deleting a group that still has items to be refused with the item count, so that I don't orphan items; I can switch it off instead.
29. As an administrator, I want the group detail and edit pages to show the 異動紀錄 badge, so that I can see who changed the group and what changed.

### Administrator: MenuItem

30. As an administrator, I want a 選單項目 MenuItem list that I can filter by group, so that I can find items in a large menu.
31. As an administrator, I want to create an item with an id, a group, a 繁中 label, an English label, a route, an icon, a sort order and an active flag, so that I can put a page in the sidebar.
32. As an administrator, I want the item id locked once the item is created, so that grants and seed scripts that reference it never break.
33. As an administrator, I want the route chosen from a dropdown of the app's real top-level routes, so that I can never link to a page that doesn't exist.
34. As an administrator, I want the route dropdown to leave out the root, login, profile and wildcard routes, and any route another item already uses, so that every item points at a distinct real feature page.
35. As an administrator, I want saving an item whose route is already used to be rejected, so that two items never claim the same page, even if two people edit at once.
36. As an administrator, I want the icon chosen from a searchable PrimeIcons dropdown with a preview, so that I don't have to remember class names or risk typos.
37. As an administrator, I want to move an item to another group, so that I can reorganise the menu.
38. As an administrator, I want the item detail page to list the roles granted the item, so that I can see who sees it.
39. As an administrator, I want deleting an item that still has grants to be refused with the grant count and a "remove grants first" message, so that access isn't removed silently; I can switch it off instead.
40. As an administrator, I want the item detail and edit pages to show the 異動紀錄 badge, so that I can see who changed the item and what changed.

### Administrator: MenuAuthorization

41. As an administrator, I want to pick a role on a 選單權限 MenuAuthorization screen, so that I can manage one role's menu access at a time.
42. As an administrator, I want the role dropdown to leave out `Admin`, so that I'm not offered grants that would have no effect.
43. As an administrator, I want the whole menu shown as a checkbox tree with the role's current grants ticked, so that I can see its access at a glance.
44. As an administrator, I want ticking a group to select or clear all of its items, so that I can grant a whole area at once.
45. As an administrator, I want switched-off groups and items listed with a `停用` tag and still grantable, so that switching an item back on restores the access it had before.
46. As an administrator, I want saving to replace the role's grants in one step, so that the role ends up with exactly what I ticked.
47. As an administrator, I want each save recorded in the AppRole's 異動紀錄 with the items added and removed, so that I can tell who granted or withdrew a page and when.
48. As an administrator, I want to be able to grant items in the 系統管理 Admin group to other roles, so that I can delegate admin pages when I decide to.

### Administrator: AppRole

49. As an administrator, I want the AppRole detail page to show how many menu items the role is granted, so that I know what a role's deletion will remove.
50. As an administrator, I want deleting an AppRole to also remove its menu grants, the same way it already removes its user links, so that no orphaned grants are left behind.

### Security

51. As the system owner, I want every MenuGroup, MenuItem and MenuAuthorization endpoint limited to the `Admin` role, so that a `User` can't edit the menu or grant themselves pages through the API.
52. As the system owner, I want the "my menu" endpoint open to any signed-in user but filtered on the server, so that the UI never receives items the user isn't granted.
53. As the system owner, I want the existing `Admin` checks (Reset password, `[Authorize(Roles)]`) to keep working unchanged, so that this feature doesn't weaken anything that is enforced today.

### Migration

54. As an administrator, I want today's sidebar seeded as menu rows when the schema is installed, so that the sidebar looks the same on day one.
55. As an administrator, I want the seed to grant the 首頁 Home and 課程管理 Course items to `User` and nothing in 系統管理 Admin, so that `User` keeps exactly the access it has today.
56. As an administrator, I want the three new menu screens seeded into the 系統管理 Admin group, so that I can find them straight away.

## Implementation Decisions

### Schema (new menu script in the database folder, which includes the seed data)

- **MenuGroup**:
  - Columns: `MenuGroupId nvarchar(50)` (PK; entered by the user and locked on edit), `pkid int IDENTITY` (not the key; used for RowAudit), `LabelZh nvarchar(100)` and `LabelEn nvarchar(100)` (both required), `Icon nvarchar(100)` (a PrimeIcons class string such as `pi pi-users`), `SortOrder int`, `IsActive bit` (default 1).
  - A group has no route.
- **MenuItem**:
  - Columns: `MenuItemId nvarchar(50)` (PK; entered by the user and locked on edit), `pkid int IDENTITY`, `MenuGroupId` (FK to MenuGroup, required), `LabelZh`, `LabelEn`, `Route nvarchar(200)` (required, starts with `/`, unique index), `Icon`, `SortOrder`, `IsActive`.
- **MenuItemRole**:
  - Columns: `RoleId nvarchar(200)` (FK to AppRole) and `MenuItemId nvarchar(50)` (FK to MenuItem), together forming the composite PK.
  - It's a pure junction table with no `pkid` and no other columns.
- **Tree shape:** exactly two levels, group → item. Groups aren't links; every item is a link and belongs to exactly one group.
- **Ordering:** `SortOrder`, then Id, for both groups and items.
- **Seed data:**
  - Today's hard-coded groups and items: 首頁 Home (FeaturedPromoItem), 系統管理 Admin (AppUser, AppRole, PublishStatus), 課程管理 Course (Course, Partner, CourseGroup), with today's labels, icons, routes and order.
  - Three new items in 系統管理 Admin: `選單群組 MenuGroup` → `/menu-groups`, `選單項目 MenuItem` → `/menu-items`, `選單權限 MenuAuthorization` → `/menu-authorization`.
  - Grants for `User` on every Home and Course item. No grants on any Admin item, and no grant rows for `Admin`.
- FKs don't cascade (per the hard rules).

### Visibility rules (one C# module above the repository)

- The repository returns the raw menu (all groups and items, active flags included) plus the grant rows. A separate, pure C# visibility module turns that into one user's menu. This keeps the rules testable through the HTTP seam with a fake repository; the filtering is **not** done in SQL.
- The rules:
  - A user holding `Admin` sees every item. Grants are ignored for Admin, and Admin never has grant rows.
  - Anyone else sees an item when at least one of their roles (the token's `role` claims) is granted it.
  - Switched-off items, and every item in a switched-off group, are hidden from everyone, Admin included.
  - A group with no visible items is left out.
  - Groups and items are ordered by `SortOrder`, then Id.
- Grants are per item only; groups can't be granted.
- No group is treated specially. The Admin group is hidden from `User` only because the seed doesn't grant its items. The old per-group `requiredRole` mechanism is removed and nothing replaces it. Granting Admin-group items to another role is allowed (trusted administrators).

### API contracts

- **`GET /api/menu/mine`**:
  - Any signed-in user may call it.
  - Returns the caller's visible tree: an ordered list of groups, each with `menuGroupId`, `labelZh`, `labelEn`, `icon` and an ordered `items` list; each item has `menuItemId`, `labelZh`, `labelEn`, `icon` and `route`.
  - Only active, visible entries are returned.
- **MenuGroup CRUD** (`[Authorize(Roles = "Admin")]` on the controller):
  - Standard list / get / create / update / delete per the code-gen convention. The list and get include an item count, and get includes the group's items.
  - The PK can't be changed on update.
  - Delete returns 409 while the group has any items, active or not, with the count in the problem details.
- **MenuItem CRUD** (`[Authorize(Roles = "Admin")]`):
  - Standard CRUD. The list can be filtered by group. Get includes a grant count and the granted roles.
  - Validation returns 400 when a required field is missing, a value is too long, the route doesn't start with `/`, or the group doesn't exist.
  - A route already used by another item returns 409.
  - The PK can't be changed on update.
  - Delete returns 409 while the item has grants, with the grant count.
- **MenuAuthorization** (`[Authorize(Roles = "Admin")]`):
  - GET for a role returns the full menu tree (inactive entries included, flagged) plus that role's granted item ids.
  - PUT for a role takes the full set of item ids. In one transaction it deletes the role's grants, reinserts them, and writes the audit entry.
  - Requests for the `Admin` role are rejected (400), unknown roles return 404, and unknown item ids return 400.
- **AppRole changes:**
  - Delete also removes the role's MenuItemRole rows in the same transaction, alongside the AppUserRole rows it already removes.
  - The AppRole detail response adds a `MenuItemCount`.
- **Unchanged:** the existing `[Authorize(Roles)]` on Reset password and the global JWT requirement.

### RowAudit

- **MenuGroup and MenuItem** follow the cross-cutting convention:
  - The repository injects `IRowAuditWriter` and logs insert, update and delete on the same connection and transaction as the change.
  - Updates and deletes load the row first.
  - Both entities expose `Pkid`.
- **Grant saves:**
  - Each PUT logs one update entry against **AppRole** (that role's `pkid`), in the same transaction as the grant rows.
  - ActionDesc names the menu items added and removed.
  - A save that changes nothing logs nothing.
  - This needs a new overload on the RowAudit writer that takes the added and removed sets for a junction instead of a before and after row.
- **Badges:** the MenuGroup and MenuItem detail pages, and their edit forms, show the 異動紀錄 badge. Grant changes show up in the existing AppRole badge.

### UI

- **MenuService** (new; the one UI seam that talks to the API about the menu):
  - Fetches `/api/menu/mine` on every app start after authentication and keeps the result in memory only (a signal). Nothing goes into sessionStorage.
  - Exposes the tree, a "loaded" state the guard can wait on, and `reload()`.
  - If the fetch fails, the tree is empty, and the 5xx toast comes from the existing interceptor.
  - It's cleared on logout.
- **Sidebar and breadcrumb** are both built from MenuService. Labels render as `中文 English`. The breadcrumb keeps today's 新增 / 檢視 / 編輯 sub-page crumbs and the My Profile special case. The hard-coded `navGroups` and its `requiredRole` filter are deleted, with no fallback.
- **Menu route guard** (new, runs alongside `authGuard` on the signed-in children):
  - Waits for MenuService to finish loading.
  - Admin always passes, and `/profile` always passes.
  - Otherwise the path must equal an item's route, or start with that route followed by `/`, for some item in the user's menu (which is active by construction).
  - Anything else redirects to the landing route with a warning toast `無權限 No permission`.
- **Landing redirect (`''`):** the route of the first item in the user's menu (first group, then first item), or `/profile` when the menu is empty. This replaces the `isAdmin() ? app-roles : featured-promo-items` rule.
- **`/menu-groups` and `/menu-items`:** standard list, detail and form features per the code-gen and UI conventions.
  - The MenuItem list has a group filter.
  - The route field is a dropdown of the top-level paths from the router config, excluding `''`, `login`, `profile`, `**` and routes other items already use; the current item's route stays selectable while editing.
  - The icon field is a searchable PrimeIcons dropdown with a preview.
  - MenuGroup detail lists its items. MenuItem detail lists its granted roles.
  - The delete actions explain a 409 with the count from the API.
- **`/menu-authorization`:**
  - A role dropdown (every AppRole except `Admin`).
  - A checkbox tree of the full menu, where a group checkbox selects or clears all its items, and inactive entries carry a `停用` tag.
  - A save button that PUTs the ticked item ids.
- **After writes:** any successful save or delete in the three menu features calls `MenuService.reload()`.
- **Sidebar entries** for the three new screens come from the seeded menu rows, not from code.

## Testing Decisions

- **What a good test looks like:** it tests behavior someone can observe from outside — HTTP status codes and response bodies, the routes and redirects a guard returns, and the DOM a component renders. It doesn't test private methods, SQL text or signal internals. Each test sets up its own data through the seam's fakes.
- **API, through the HTTP seam** (`CmsApiFactory` + fake repositories; prior art in the existing API test classes such as AppRoles, AppUsers, CourseGroups and Authorization):
  - `GET /api/menu/mine`:
    - role filtering, including the union across several roles
    - the Admin bypass
    - inactive items and inactive groups hidden for everyone, Admin included
    - groups with no visible items left out
    - ordering
    - 401 with no token
  - MenuGroup and MenuItem CRUD: list, filter, get, create, update, 400 validation, the route-unique 409, the locked PK, the delete 409s with counts, and 403 for `User`.
  - MenuAuthorization: GET for a role, PUT replacing the whole set, Admin rejected, unknown role 404, unknown item 400, and 403 for `User`.
  - AppRole: delete removes grants, and detail includes `MenuItemCount`.
- **RowAudit writer unit tests** (prior art: the existing RowAudit writer tests): the new junction overload's ActionDesc for added only, removed only, both, and no change (which logs nothing), plus the PrimaryKeyValues, UserName and transaction pass-through.
- **No real-database repository tests for this feature.** The menu tables exist only after the menu schema script has been run, so such tests would fail instead of being skipped wherever the database is reachable. The SQL and the same-transaction audit writes are checked by hand against the real database after the build.
- **UI specs** (prior art: the existing auth guard, app and feature specs, and `provideRowAuditStub()`):
  - MenuService with `HttpTestingController`: fetches on start, `reload()` fetches again, a failed fetch leaves an empty tree, and logout clears it.
  - Menu guard and landing redirect with a stubbed MenuService: granted path allowed, sub-path allowed, ungranted path redirected with a toast, `/profile` allowed, Admin allowed, the guard waits for loading, and the landing route is the first item or `/profile` when the menu is empty.
  - App shell: sidebar groups and items rendered from the stubbed MenuService, and the breadcrumb for list / new / view / edit / profile.
  - MenuGroup and MenuItem list, detail and form components, and the MenuAuthorization component (role dropdown without Admin, group checkbox selecting all, `停用` tag, the save payload, and `reload()` after a write).

## Out of Scope

- **API enforcement of grants:** making controllers check menu grants, so that an ungranted `User` gets 403 from feature APIs. The route guard and the hidden sidebar are UI-only. This is deliberately left out, and no ticket is opened for it now.
- Menus deeper than two levels, and groups that act as links.
- Grants at group level, and deny rules.
- A language switcher; labels always render as `中文 English`.
- Drag-and-drop reordering; ordering is set with the int `SortOrder`.
- Pushing menu changes to other users' open sessions; they see changes on refresh or next login.
- Caching the menu in browser storage.
- Special protection for the 系統管理 Admin group.

## Further Notes

- `Admin` and `User` are the only roles in the database today. `Admin` holds one user and `User` holds two.
- The existing `isAdmin()` checks in the UI (Reset password button, etc.) stay as they are. Only the sidebar's `requiredRole` and the hard-coded landing rule go away.
- The menu schema script must be run, and the API restarted, before the feature works. The new endpoints, guard and seed data all depend on it.
