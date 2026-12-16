/** A MenuItem as listed on the MenuGroup detail page. */
export interface MenuGroupItem {
  menuItemId: string;
  labelZh: string;
  labelEn: string;
  route: string;
  icon: string | null;
  sortOrder: number;
  isActive: boolean;
}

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
  items: MenuGroupItem[];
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

/** `中文 English`, the same way the sidebar renders it. */
export function menuGroupLabel(g: { labelZh: string; labelEn: string }): string {
  return `${g.labelZh} ${g.labelEn}`;
}
