import { MenuGroup } from './menu-group.model';

/** Shared fixtures for MenuGroup component specs. */
export const GROUPS: MenuGroup[] = [
  {
    pkid: 1,
    menuGroupId: 'Home',
    labelZh: '首頁',
    labelEn: 'Home',
    icon: 'pi pi-home',
    sortOrder: 10,
    isActive: true,
    itemCount: 1,
    items: [
      {
        menuItemId: 'FeaturedPromoItem',
        labelZh: '上稿作業',
        labelEn: 'FeaturedPromoItem',
        route: '/featured-promo-items',
        icon: 'pi pi-megaphone',
        sortOrder: 10,
        isActive: true,
      },
    ],
  },
  {
    pkid: 4,
    menuGroupId: 'Report',
    labelZh: '報表',
    labelEn: 'Report',
    icon: null,
    sortOrder: 40,
    isActive: false,
    itemCount: 0,
    items: [],
  },
];
