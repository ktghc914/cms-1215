import { MenuGroup } from '../menu-groups/menu-group.model';
import { MenuItemSummary } from '../menu-items/menu-item.model';

/** A menu group in the authorization tree (inactive groups / items included, flagged). */
export interface MenuAuthorizationGroup
  extends Pick<MenuGroup, 'menuGroupId' | 'labelZh' | 'labelEn' | 'icon' | 'sortOrder' | 'isActive'> {
  items: MenuItemSummary[];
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
