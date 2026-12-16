import { inject } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { CanActivateFn, Router, UrlTree } from '@angular/router';
import { MessageService } from 'primeng/api';
import { Observable, filter, map, of, take } from 'rxjs';

import { AuthService } from '../auth/auth.service';
import { PROFILE_ROUTE } from '../auth/user-menu/user-menu';
import { MyMenuGroup } from './menu.model';
import { MenuService } from './menu.service';

export const NO_PERMISSION_SUMMARY = '無權限 No permission';

/** Where a user lands: the first item of their menu (first group, then first item), else their profile. */
export function landingRoute(tree: MyMenuGroup[]): string {
  return tree.flatMap((g) => g.items)[0]?.route ?? PROFILE_ROUTE;
}

/** True when `path` is an item's route or below it (`/courses`, `/courses/new`, `/courses/7/edit`). */
export function isInMenu(tree: MyMenuGroup[], path: string): boolean {
  return tree.some((g) =>
    g.items.some((i) => path === i.route || path.startsWith(i.route + '/')),
  );
}

/** Emits the menu once it has loaded (at once when it already has), so a refresh isn't judged on an empty tree. */
function whenMenuLoaded(menu: MenuService): Observable<MyMenuGroup[]> {
  if (menu.loaded()) return of(menu.tree());
  return toObservable(menu.loaded).pipe(
    filter(Boolean),
    take(1),
    map(() => menu.tree()),
  );
}

/**
 * Lets a signed-in user open only what their menu shows. Admin goes everywhere and `/profile` is always open;
 * anything else redirects to the landing page with a warning. Runs after `authGuard` (which owns signed-out).
 */
export const menuGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  if (!auth.isAuthenticated() || auth.isAdmin()) return true;

  const path = state.url.split(/[?#]/)[0];
  if (path === '/' || path === PROFILE_ROUTE || path.startsWith(PROFILE_ROUTE + '/')) return true;

  const router = inject(Router);
  const messages = inject(MessageService);
  return whenMenuLoaded(inject(MenuService)).pipe(
    map((tree): boolean | UrlTree => {
      if (isInMenu(tree, path)) return true;
      messages.add({ severity: 'warn', summary: NO_PERMISSION_SUMMARY, detail: path });
      return router.createUrlTree([landingRoute(tree)]);
    }),
  );
};

/** The `''` route: waits for the menu, then sends the user to its first item (or `/profile` when it's empty). */
export const landingGuard: CanActivateFn = () => {
  const router = inject(Router);
  return whenMenuLoaded(inject(MenuService)).pipe(
    map((tree) => router.createUrlTree([landingRoute(tree)])),
  );
};
