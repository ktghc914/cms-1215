import { AppRoleLookup } from '../app-users/app-user.model';
import { MenuAuthorization } from './menu-authorization.model';

/** GET /api/lookups/appRoles, including Admin (the page must leave it out). */
export const ROLE_LOOKUPS: AppRoleLookup[] = [
  { roleId: 'Admin', roleName: 'Administrator' },
  { roleId: 'Editor', roleName: 'Editor' },
  { roleId: 'User', roleName: 'User' },
];

/** User's authorization: the seeded menu with Admin group inactive and Partner inactive. */
export const USER_AUTHORIZATION: MenuAuthorization = {
  roleId: 'User',
  groups: [
    {
      menuGroupId: 'Home',
      labelZh: '首頁',
      labelEn: 'Home',
      icon: 'pi pi-home',
      sortOrder: 10,
      isActive: true,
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
      menuGroupId: 'Admin',
      labelZh: '系統管理',
      labelEn: 'Admin',
      icon: 'pi pi-shield',
      sortOrder: 20,
      isActive: false,
      items: [
        {
          menuItemId: 'AppUser',
          labelZh: '使用者',
          labelEn: 'AppUser',
          route: '/app-users',
          icon: 'pi pi-users',
          sortOrder: 10,
          isActive: true,
        },
        {
          menuItemId: 'AppRole',
          labelZh: '角色',
          labelEn: 'AppRole',
          route: '/app-roles',
          icon: 'pi pi-id-card',
          sortOrder: 20,
          isActive: true,
        },
      ],
    },
    {
      menuGroupId: 'Course',
      labelZh: '課程管理',
      labelEn: 'Course',
      icon: 'pi pi-book',
      sortOrder: 30,
      isActive: true,
      items: [
        {
          menuItemId: 'Course',
          labelZh: '課程',
          labelEn: 'Course',
          route: '/courses',
          icon: 'pi pi-book',
          sortOrder: 10,
          isActive: true,
        },
        {
          menuItemId: 'Partner',
          labelZh: '合作廠商',
          labelEn: 'Partner',
          route: '/partners',
          icon: 'pi pi-briefcase',
          sortOrder: 20,
          isActive: false,
        },
      ],
    },
  ],
  menuItemIds: ['Course', 'FeaturedPromoItem'],
};
