import { MenuItemSummary } from '../menu-items/menu-item.model';

/** Response model from GET /api/menuGroups. */
export interface MenuGroup {
  pkid: number;
  menuGroupId: string;
  labelZh: string;
  labelEn: string;
  icon: string | null;
  sortOrder: number;
  isActive: boolean;
  itemCount: number;
  /** Populated on GET /api/menuGroups/{id} only. */
  items: MenuItemSummary[];
}

/** Write DTO for POST / PUT /api/menuGroups. MenuGroupId is the PK and is locked on edit. */
export interface MenuGroupRequest {
  pkid: number;
  menuGroupId: string;
  labelZh: string;
  labelEn: string;
  icon: string | null;
  sortOrder: number;
  isActive: boolean;
}

/** Search DTO for POST /api/menuGroups/query. */
export interface MenuGroupQuery {
  keyword?: string | null;
  isActive?: boolean | null;
}
