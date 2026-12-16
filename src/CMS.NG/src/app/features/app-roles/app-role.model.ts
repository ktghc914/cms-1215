export interface AppUserLookup {
  userId: string;
  userName: string;
}

/** Response model from GET /api/appRoles. */
export interface AppRole {
  pkid: number;
  roleId: string;
  roleName: string;
  permissionLevel: number;
  description: string | null;
  userCount: number;
  /** Number of menu items granted to this role (MenuItemRole). */
  menuItemCount: number;
  users: AppUserLookup[];
}

/** Write DTO for POST / PUT /api/appRoles. */
export interface AppRoleRequest {
  pkid: number;
  roleId: string;
  roleName: string;
  permissionLevel: number;
  description: string | null;
  userIds: string[];
}

/** Search DTO for POST /api/appRoles/query. */
export interface AppRoleQuery {
  keyword?: string | null;
  permissionLevelMin?: number | null;
  permissionLevelMax?: number | null;
  userId?: string | null;
}
