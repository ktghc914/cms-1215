/** Slim AppRole projection (GET /api/lookups/appRoles, and AppUser.roles). */
export interface AppRoleLookup {
  roleId: string;
  roleName: string;
}

/**
 * Response model from GET /api/appUsers.
 * There is deliberately no password field: PasswordHash never leaves the API.
 */
export interface AppUser {
  pkid: number;
  userId: string;
  userName: string;
  isActive: boolean;
  /** SQL datetime without zone, already local time (the API writes local now); show as is, no 'Z'. Read-only. */
  passwordUpdatedTime: string | null;
  roleCount: number;
  roles: AppRoleLookup[];
}

/** Write DTO for POST / PUT /api/appUsers (no password: the server sets the default on create). */
export interface AppUserRequest {
  pkid: number;
  userId: string;
  userName: string;
  isActive: boolean;
  roleIds: string[];
}

/** Search DTO for POST /api/appUsers/query. */
export interface AppUserQuery {
  keyword?: string | null;
  isActive?: boolean | null;
  roleId?: string | null;
  /** 'yyyy-MM-dd', inclusive. */
  passwordUpdatedFrom?: string | null;
  /** 'yyyy-MM-dd', inclusive. */
  passwordUpdatedTo?: string | null;
}
