import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { ToastModule } from 'primeng/toast';
import { filter, map } from 'rxjs';

import { AuthService } from './core/auth/auth.service';
import { PROFILE_LABEL, PROFILE_ROUTE, UserMenu } from './core/auth/user-menu/user-menu';
import { zhEnLabel } from './core/menu/menu.model';
import { MenuService } from './core/menu/menu.service';

/** Below this width the sidebar becomes an overlay (Ultima "mobile" mode). */
export const MOBILE_BREAKPOINT = 992;

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ToastModule, ConfirmDialogModule, UserMenu],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);

  /**
   * Sidebar navigation: the signed-in user's menu from the API (MenuGroup / MenuItem rows, already filtered
   * by role). Each group renders as an Ultima-style section (uppercase header + items).
   */
  protected readonly menu = inject(MenuService).tree;
  protected readonly zhEnLabel = zhEnLabel;

  /** Desktop: sidebar hidden ("static inactive"). */
  protected readonly menuInactive = signal(false);
  /** Mobile: sidebar shown as an overlay. */
  protected readonly mobileMenuActive = signal(false);

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  /** The app shell (topbar, sidebar, breadcrumb) only for a signed-in user; the login page is full-screen. */
  protected readonly showShell = computed(
    () =>
      !!this.auth.profile() &&
      !this.auth.mustChangePassword() && // restricted session: no sidebar / topbar menu
      !(this.url() ?? '').startsWith('/login'),
  );

  /** Breadcrumb derived from the menu tree + the sub-page (new / view / edit). */
  protected readonly breadcrumb = computed(() => {
    const url = (this.url() ?? '').split(/[?#]/)[0];
    if (url === PROFILE_ROUTE) return [{ label: PROFILE_LABEL }];
    for (const group of this.menu()) {
      const item = group.items.find((i) => url === i.route || url.startsWith(i.route + '/'));
      if (!item) continue;

      const crumbs: { label: string; route?: string }[] = [
        { label: zhEnLabel(group) },
        { label: zhEnLabel(item), route: item.route },
      ];
      const rest = url.slice(item.route.length).split('/').filter(Boolean);
      if (rest[0] === 'new') {
        crumbs.push({ label: '新增' });
      } else if (rest.length === 1) {
        crumbs.push({ label: `檢視 ${decodeURIComponent(rest[0])}` });
      } else if (rest[1] === 'edit') {
        crumbs.push({ label: `編輯 ${decodeURIComponent(rest[0])}` });
      }
      return crumbs;
    }
    return [];
  });

  constructor() {
    // Close the overlay menu after navigating on small screens.
    this.router.events
      .pipe(filter((e) => e instanceof NavigationEnd))
      .subscribe(() => this.mobileMenuActive.set(false));
  }

  protected toggleMenu(): void {
    if (window.innerWidth >= MOBILE_BREAKPOINT) {
      this.menuInactive.update((v) => !v);
    } else {
      this.mobileMenuActive.update((v) => !v);
    }
  }

  protected closeMobileMenu(): void {
    this.mobileMenuActive.set(false);
  }
}
