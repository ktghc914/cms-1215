import { AppRoleLookup } from '../app-users/app-user.model';

/** Slim MenuGroup from GET /api/lookups/menuGroups (group filter / select, MenuItem's group nav object). */
export interface MenuGroupLookup {
  menuGroupId: string;
  labelZh: string;
  labelEn: string;
}

/** A MenuItem's own display columns: MenuGroup detail and the authorization tree list these. */
export interface MenuItemSummary {
  menuItemId: string;
  labelZh: string;
  labelEn: string;
  route: string;
  icon: string | null;
  sortOrder: number;
  isActive: boolean;
}

/** Response model from GET /api/menuItems. MenuItemId is the (string) PK; pkid feeds the 異動紀錄 badge. */
export interface MenuItem extends MenuItemSummary {
  pkid: number;
  menuGroupId: string;
  /** FK nav object. */
  menuGroup: MenuGroupLookup;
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
