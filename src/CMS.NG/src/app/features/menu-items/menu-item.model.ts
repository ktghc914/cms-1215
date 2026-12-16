import { AppRoleLookup } from '../app-users/app-user.model';

/** Slim MenuGroup from GET /api/lookups/menuGroups (group filter / select). */
export interface MenuGroupLookup {
  menuGroupId: string;
  labelZh: string;
  labelEn: string;
}

/** Response model from GET /api/menuItems. MenuItemId is the (string) PK; pkid feeds the 異動紀錄 badge. */
export interface MenuItem {
  pkid: number;
  menuItemId: string;
  menuGroupId: string;
  labelZh: string;
  labelEn: string;
  route: string;
  icon: string | null;
  sortOrder: number;
  isActive: boolean;
  menuGroupLabelZh: string | null;
  menuGroupLabelEn: string | null;
  grantCount: number;
  /** Granted roles (filled on GET /api/menuItems/{id}). */
  roles: AppRoleLookup[];
}

/** Write DTO for POST / PUT /api/menuItems. */
export interface MenuItemRequest {
  pkid: number;
  menuItemId: string;
  menuGroupId: string;
  labelZh: string;
  labelEn: string;
  route: string;
  icon: string | null;
  sortOrder: number;
  isActive: boolean;
}

/** Search DTO for POST /api/menuItems/query. */
export interface MenuItemQuery {
  keyword?: string | null;
  menuGroupId?: string | null;
  isActive?: boolean | null;
}

/** `中文 English`, as the sidebar renders labels. */
export function menuGroupLabel(group: MenuGroupLookup): string {
  return `${group.labelZh} ${group.labelEn}`;
}
