import { Provider, signal } from '@angular/core';

import { MyMenuGroup } from './menu.model';
import { MenuService } from './menu.service';

/** A menu as GET /api/menu/mine returns it (an Admin's view of the seed, trimmed). */
export const MY_MENU: MyMenuGroup[] = [
  {
    menuGroupId: 'Home',
    labelZh: '首頁',
    labelEn: 'Home',
    icon: 'pi pi-home',
    items: [
      {
        menuItemId: 'FeaturedPromoItem',
        labelZh: '上稿作業',
        labelEn: 'FeaturedPromoItem',
        icon: 'pi pi-megaphone',
        route: '/featured-promo-items',
      },
    ],
  },
  {
    menuGroupId: 'Admin',
    labelZh: '系統管理',
    labelEn: 'Admin',
    icon: 'pi pi-shield',
    items: [
      { menuItemId: 'AppUser', labelZh: '使用者', labelEn: 'AppUser', icon: 'pi pi-users', route: '/app-users' },
      { menuItemId: 'AppRole', labelZh: '角色', labelEn: 'AppRole', icon: 'pi pi-id-card', route: '/app-roles' },
    ],
  },
];

/** A MenuService stand-in for shell / page specs: a fixed tree, already loaded, no HTTP. */
export class MenuServiceStub {
  readonly tree = signal<MyMenuGroup[]>([]);
  readonly loaded = signal(true);
  /** How often `reload()` was called (this file is in the app build, so no jasmine spies here). */
  reloadCalls = 0;

  constructor(tree: MyMenuGroup[]) {
    this.tree.set(structuredClone(tree));
  }

  reload(): void {
    this.reloadCalls++;
  }
}

export function provideMenuStub(tree: MyMenuGroup[] = MY_MENU): Provider {
  return { provide: MenuService, useFactory: () => new MenuServiceStub(tree) };
}
