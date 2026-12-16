import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { ToastModule } from 'primeng/toast';
import { filter, map } from 'rxjs';

import { ADMIN_ROLE, AuthService } from './core/auth/auth.service';
import { PROFILE_LABEL, PROFILE_ROUTE, UserMenu } from './core/auth/user-menu/user-menu';

export interface NavItem {
  label: string;
  icon: string;
  route: string;
}

export interface NavGroup {
  label: string;
  icon: string;
  items: NavItem[];
  /** Shown only when the signed-in user's token carries this role. */
  requiredRole?: string;
}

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
   * Sidebar navigation. Each group renders as an Ultima-style section
   * (uppercase header + items). Add new features under the appropriate group.
   */
  protected readonly navGroups: NavGroup[] = [
    {
      label: '首頁 Home',
      icon: 'pi pi-home',
      items: [
        { label: '上稿作業 FeaturedPromoItem', icon: 'pi pi-megaphone', route: '/featured-promo-items' },
      ],
    },
    {
      label: '系統管理 Admin',
      icon: 'pi pi-shield',
      requiredRole: ADMIN_ROLE,
      items: [
        { label: '使用者 AppUser', icon: 'pi pi-users', route: '/app-users' },
        { label: '角色 AppRole', icon: 'pi pi-id-card', route: '/app-roles' },
        { label: '發布狀態 PublishStatus', icon: 'pi pi-flag', route: '/publish-statuses' },
      ],
    },
    {
      label: '課程管理 Course',
      icon: 'pi pi-book',
      items: [
        { label: '課程 Course', icon: 'pi pi-book', route: '/courses' },
        { label: '合作廠商 Partner', icon: 'pi pi-briefcase', route: '/partners' },
        { label: '課程群組 CourseGroup', icon: 'pi pi-sitemap', route: '/course-groups' },
      ],
    },
  ];

  /** Sidebar groups the user may see (roles come from the token in the stored profile). */
  protected readonly visibleNavGroups = computed(() => {
    const roles = this.auth.roles();
    return this.navGroups.filter((g) => !g.requiredRole || roles.includes(g.requiredRole));
  });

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
    () => !!this.auth.profile() && !(this.url() ?? '').startsWith('/login'),
  );

  /** Breadcrumb derived from the nav tree + the sub-page (new / view / edit). */
  protected readonly breadcrumb = computed(() => {
    const url = (this.url() ?? '').split(/[?#]/)[0];
    if (url === PROFILE_ROUTE) return [{ label: PROFILE_LABEL }];
    for (const group of this.navGroups) {
      const item = group.items.find((i) => url === i.route || url.startsWith(i.route + '/'));
      if (!item) continue;

      const crumbs: { label: string; route?: string }[] = [
        { label: group.label },
        { label: item.label, route: item.route },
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

  /** "系統管理 Admin" → { zh: "系統管理", en: "ADMIN" } for the section header. */
  protected splitLabel(label: string): { zh: string; en: string } {
    const i = label.lastIndexOf(' ');
    return i < 0 ? { zh: label, en: '' } : { zh: label.slice(0, i), en: label.slice(i + 1) };
  }
}
