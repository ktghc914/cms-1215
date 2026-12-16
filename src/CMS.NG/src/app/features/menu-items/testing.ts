import { MenuGroupLookup, MenuItem } from './menu-item.model';

/** Shared fixtures for MenuItem component specs. */
export const MENU_GROUPS: MenuGroupLookup[] = [
  { menuGroupId: 'Home', labelZh: '首頁', labelEn: 'Home' },
  { menuGroupId: 'Admin', labelZh: '系統管理', labelEn: 'Admin' },
];

export const MENU_ITEMS: MenuItem[] = [
  {
    pkid: 1,
    menuItemId: 'FeaturedPromoItem',
    menuGroupId: 'Home',
    labelZh: '上稿作業',
    labelEn: 'FeaturedPromoItem',
    route: '/featured-promo-items',
    icon: 'pi pi-megaphone',
    sortOrder: 10,
    isActive: true,
    menuGroup: { menuGroupId: 'Home', labelZh: '首頁', labelEn: 'Home' },
    grantCount: 1,
    roles: [{ roleId: 'User', roleName: 'User' }],
  },
  {
    pkid: 2,
    menuItemId: 'AppUser',
    menuGroupId: 'Admin',
    labelZh: '使用者',
    labelEn: 'AppUser',
    route: '/app-users',
    icon: 'pi pi-users',
    sortOrder: 10,
    isActive: false,
    menuGroup: { menuGroupId: 'Admin', labelZh: '系統管理', labelEn: 'Admin' },
    grantCount: 0,
    roles: [],
  },
];
