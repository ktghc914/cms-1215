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

/** POST /api/appUsers response: the new user plus the one-time password, shown once and never stored in clear. */
export interface AppUserCreated extends AppUser {
  initialPassword: string;
}

/** POST /api/Auth/reset-password response: the one-time password, shown once. */
export interface ResetPasswordResult {
  initialPassword: string;
}

/** Write DTO for POST / PUT /api/appUsers (no password: the server creates a one-time password on create). */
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
