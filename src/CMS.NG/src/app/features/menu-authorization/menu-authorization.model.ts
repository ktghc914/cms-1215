/** A menu item in the authorization tree (inactive ones included, flagged). */
export interface MenuAuthorizationItem {
  menuItemId: string;
  labelZh: string;
  labelEn: string;
  route: string;
  icon: string | null;
  sortOrder: number;
  isActive: boolean;
}

/** A menu group in the authorization tree. */
export interface MenuAuthorizationGroup {
  menuGroupId: string;
  labelZh: string;
  labelEn: string;
  icon: string | null;
  sortOrder: number;
  isActive: boolean;
  items: MenuAuthorizationItem[];
}

/** Response of GET /api/menuAuthorization/{roleId}: the full menu plus the role's granted item ids. */
export interface MenuAuthorization {
  roleId: string;
  groups: MenuAuthorizationGroup[];
  menuItemIds: string[];
}

/** Body of PUT /api/menuAuthorization/{roleId}: the role's complete new grant set. */
export interface MenuAuthorizationRequest {
  menuItemIds: string[];
}
