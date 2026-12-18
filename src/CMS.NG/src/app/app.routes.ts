import { Routes } from '@angular/router';

import { authGuard, forcedChangeGuard } from './core/auth/auth.guard';
import { landingGuard, menuGuard } from './core/menu/menu.guard';

/** Signed-in pages (all behind authGuard). */
const appRoutes: Routes = [
  // Everyone lands on the first item of their own menu (or /profile when it's empty). A guard, not a redirect,
  // because it has to wait for the menu to load; authGuard on the parent sends the signed-out to plain /login.
  { path: '', pathMatch: 'full', canActivate: [landingGuard], children: [] },
  {
    path: 'app-roles',
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./features/app-roles/app-role-list/app-role-list').then((m) => m.AppRoleList),
      },
      {
        path: 'new',
        loadComponent: () =>
          import('./features/app-roles/app-role-form/app-role-form').then((m) => m.AppRoleForm),
      },
      {
        path: ':id',
        loadComponent: () =>
          import('./features/app-roles/app-role-detail/app-role-detail').then(
            (m) => m.AppRoleDetail,
          ),
      },
      {
        path: ':id/edit',
        loadComponent: () =>
          import('./features/app-roles/app-role-form/app-role-form').then((m) => m.AppRoleForm),
      },
    ],
  },
  {
    path: 'app-users',
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./features/app-users/app-user-list/app-user-list').then((m) => m.AppUserList),
      },
      {
        path: 'new',
        loadComponent: () =>
          import('./features/app-users/app-user-form/app-user-form').then((m) => m.AppUserForm),
      },
      {
        path: ':id',
        loadComponent: () =>
          import('./features/app-users/app-user-detail/app-user-detail').then(
            (m) => m.AppUserDetail,
          ),
      },
      {
        path: ':id/edit',
        loadComponent: () =>
          import('./features/app-users/app-user-form/app-user-form').then((m) => m.AppUserForm),
      },
    ],
  },
  {
    path: 'publish-statuses',
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./features/publish-statuses/publish-status-list/publish-status-list').then(
            (m) => m.PublishStatusList,
          ),
      },
      {
        path: 'new',
        loadComponent: () =>
          import('./features/publish-statuses/publish-status-form/publish-status-form').then(
            (m) => m.PublishStatusForm,
          ),
      },
      {
        path: ':id',
        loadComponent: () =>
          import('./features/publish-statuses/publish-status-detail/publish-status-detail').then(
            (m) => m.PublishStatusDetail,
          ),
      },
      {
        path: ':id/edit',
        loadComponent: () =>
          import('./features/publish-statuses/publish-status-form/publish-status-form').then(
            (m) => m.PublishStatusForm,
          ),
      },
    ],
  },
  {
    path: 'partners',
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./features/partners/partner-list/partner-list').then((m) => m.PartnerList),
      },
      {
        path: 'new',
        loadComponent: () =>
          import('./features/partners/partner-form/partner-form').then((m) => m.PartnerForm),
      },
      {
        path: ':id',
        loadComponent: () =>
          import('./features/partners/partner-detail/partner-detail').then((m) => m.PartnerDetail),
      },
      {
        path: ':id/edit',
        loadComponent: () =>
          import('./features/partners/partner-form/partner-form').then((m) => m.PartnerForm),
      },
    ],
  },
  {
    path: 'course-groups',
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./features/course-groups/course-group-list/course-group-list').then(
            (m) => m.CourseGroupList,
          ),
      },
      {
        path: 'new',
        loadComponent: () =>
          import('./features/course-groups/course-group-form/course-group-form').then(
            (m) => m.CourseGroupForm,
          ),
      },
      {
        path: ':id',
        loadComponent: () =>
          import('./features/course-groups/course-group-detail/course-group-detail').then(
            (m) => m.CourseGroupDetail,
          ),
      },
      {
        path: ':id/edit',
        loadComponent: () =>
          import('./features/course-groups/course-group-form/course-group-form').then(
            (m) => m.CourseGroupForm,
          ),
      },
    ],
  },
  {
    path: 'courses',
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./features/courses/course-list/course-list').then((m) => m.CourseList),
      },
      {
        path: 'new',
        loadComponent: () =>
          import('./features/courses/course-form/course-form').then((m) => m.CourseForm),
      },
      {
        path: ':id',
        loadComponent: () =>
          import('./features/courses/course-detail/course-detail').then((m) => m.CourseDetail),
      },
      {
        path: ':id/edit',
        loadComponent: () =>
          import('./features/courses/course-form/course-form').then((m) => m.CourseForm),
      },
    ],
  },
  {
    // Bespoke page: Edit / New / Paste open inline forms on the weekly list, so there are no sub-routes.
    path: 'featured-promo-items',
    loadComponent: () =>
      import('./features/featured-promo-items/featured-promo-item-list/featured-promo-item-list').then(
        (m) => m.FeaturedPromoItemList,
      ),
  },
  // #5 選單項目 MenuItem (Admin-only API)
  {
    path: 'menu-items',
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./features/menu-items/menu-item-list/menu-item-list').then((m) => m.MenuItemList),
      },
      {
        path: 'new',
        loadComponent: () =>
          import('./features/menu-items/menu-item-form/menu-item-form').then((m) => m.MenuItemForm),
      },
      {
        path: ':id',
        loadComponent: () =>
          import('./features/menu-items/menu-item-detail/menu-item-detail').then(
            (m) => m.MenuItemDetail,
          ),
      },
      {
        path: ':id/edit',
        loadComponent: () =>
          import('./features/menu-items/menu-item-form/menu-item-form').then((m) => m.MenuItemForm),
      },
    ],
  },
  {
    // 選單群組 MenuGroup (#4)
    path: 'menu-groups',
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./features/menu-groups/menu-group-list/menu-group-list').then(
            (m) => m.MenuGroupList,
          ),
      },
      {
        path: 'new',
        loadComponent: () =>
          import('./features/menu-groups/menu-group-form/menu-group-form').then(
            (m) => m.MenuGroupForm,
          ),
      },
      {
        path: ':id',
        loadComponent: () =>
          import('./features/menu-groups/menu-group-detail/menu-group-detail').then(
            (m) => m.MenuGroupDetail,
          ),
      },
      {
        path: ':id/edit',
        loadComponent: () =>
          import('./features/menu-groups/menu-group-form/menu-group-form').then(
            (m) => m.MenuGroupForm,
          ),
      },
    ],
  },
  {
    // 選單權限 (#6): one page, the role is picked on the page itself.
    path: 'menu-authorization',
    loadComponent: () =>
      import('./features/menu-authorization/menu-authorization-page/menu-authorization-page').then(
        (m) => m.MenuAuthorizationPage,
      ),
  },
  {
    // Agent Token Usage: read-only Admin report (the API refuses non-Admin).
    path: 'token-report',
    loadComponent: () =>
      import('./features/token-report/token-report-list/token-report-list').then(
        (m) => m.TokenReportList,
      ),
  },
  {
    // Token dashboard: read-only Admin summary over the same daily rollup (the API refuses non-Admin).
    path: 'token-dashboard',
    loadComponent: () =>
      import('./features/token-dashboard/token-dashboard').then((m) => m.TokenDashboard),
  },
  {
    // The signed-in user's own profile (any role); linked from the topbar user menu.
    path: 'profile',
    loadComponent: () => import('./core/auth/profile/profile').then((m) => m.Profile),
  },
  { path: '**', redirectTo: '/' },
];

export const routes: Routes = [
  // Public: the only page reachable without a token.
  {
    path: 'login',
    loadComponent: () => import('./core/auth/login/login').then((m) => m.Login),
  },
  // Default-password sessions land here and nowhere else (authGuard redirects every other route to it).
  {
    path: 'change-password-required',
    canActivate: [forcedChangeGuard],
    loadComponent: () =>
      import('./core/auth/forced-change-password/forced-change-password').then((m) => m.ForcedChangePassword),
  },
  // canActivateChild re-checks on every in-app navigation, so an expired token is caught too.
  { path: '', canActivate: [authGuard], canActivateChild: [authGuard, menuGuard], children: appRoutes },
];
