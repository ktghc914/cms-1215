import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';

import { environment } from '@env/environment';

/** POST /api/Auth/login response, kept in session storage while signed in. */
export interface AuthProfile {
  userId: string;
  userName: string;
  accessToken: string;
}

/** GET / PUT /api/Auth/profile response: the signed-in user as stored in the DB. */
export interface UserProfile {
  userId: string;
  userName: string;
  roleIds: string[];
}

/** POST /api/Auth/change-password body (plain text; the API hashes it — no hash ever reaches the UI). */
export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
  confirmNewPassword: string;
}

export interface ChangePasswordResponse {
  userId: string;
  userName: string;
  accessToken: string;
}

export interface LoginRequest {
  userId: string;
  password: string;
}

/** Session storage key of the signed-in profile. */
export const AUTH_PROFILE_KEY = 'cms-auth-profile';
export const LOGIN_URL = `${environment.apiBaseUrl}/Auth/login`;
export const PROFILE_URL = `${environment.apiBaseUrl}/Auth/profile`;
export const CHANGE_PASSWORD_URL = `${environment.apiBaseUrl}/Auth/change-password`;
/** Claim on a restricted token (default-password login). */
export const PWD_CHANGE_CLAIM = 'pwd_change';
export const FORCED_CHANGE_ROUTE = '/change-password-required';
export const ADMIN_ROLE = 'Admin';

/** Decodes the JWT payload (base64url JSON, UTF-8). No signature check: the API does that. */
export function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const part = token.split('.')[1];
  if (!part) return null;
  try {
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=');
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const payload = JSON.parse(new TextDecoder().decode(bytes));
    return payload && typeof payload === 'object' ? payload : null;
  } catch {
    return null;
  }
}

/** The `role` claim is a string for one role and an array for several. */
export function rolesFromToken(token: string): string[] {
  const role = decodeJwtPayload(token)?.['role'];
  if (typeof role === 'string') return [role];
  return Array.isArray(role) ? role.filter((r): r is string => typeof r === 'string') : [];
}

/** True when the token's `exp` (seconds) has passed; tokens without `exp` count as expired. */
export function isTokenExpired(token: string, nowMs = Date.now()): boolean {
  const exp = decodeJwtPayload(token)?.['exp'];
  return typeof exp !== 'number' || exp * 1000 <= nowMs;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly _profile = signal<AuthProfile | null>(readProfile());

  readonly profile = this._profile.asReadonly();
  readonly userName = computed(() => this._profile()?.userName ?? '');
  readonly roles = computed(() => {
    const token = this._profile()?.accessToken;
    return token ? rolesFromToken(token) : [];
  });
  /** Restricted session: the token carries `pwd_change`, so only change-password works until it is swapped. */
  readonly mustChangePassword = computed(() => {
    const token = this._profile()?.accessToken;
    return !!token && !!decodeJwtPayload(token)?.[PWD_CHANGE_CLAIM];
  });
  readonly isAdmin = computed(() => this.roles().includes(ADMIN_ROLE));

  /** The stored access token, or null when signed out. */
  token(): string | null {
    return this._profile()?.accessToken ?? null;
  }

  /** Signed in with a token that hasn't expired. */
  isAuthenticated(): boolean {
    const token = this.token();
    return !!token && !isTokenExpired(token);
  }

  hasRole(role: string): boolean {
    return this.roles().includes(role);
  }

  login(request: LoginRequest): Observable<AuthProfile> {
    return this.http.post<AuthProfile>(LOGIN_URL, request).pipe(
      tap((res) => {
        const profile: AuthProfile = {
          userId: res.userId,
          userName: res.userName,
          accessToken: res.accessToken,
        };
        sessionStorage.setItem(AUTH_PROFILE_KEY, JSON.stringify(profile));
        this._profile.set(profile);
      }),
    );
  }

  /** The signed-in user's profile (the API takes the UserId from the token). */
  getProfile(): Observable<UserProfile> {
    return this.http.get<UserProfile>(PROFILE_URL);
  }

  /**
   * Renames the signed-in user. Only `userName` is sent: the API takes the UserId from the token.
   * On success the shell's UserName and the stored session profile are updated (the token is kept).
   */
  updateUserName(userName: string): Observable<UserProfile> {
    return this.http.put<UserProfile>(PROFILE_URL, { userName }).pipe(
      tap((res) => {
        const current = this._profile();
        if (!current) return;
        const profile: AuthProfile = { ...current, userName: res.userName };
        sessionStorage.setItem(AUTH_PROFILE_KEY, JSON.stringify(profile));
        this._profile.set(profile);
      }),
    );
  }

  /**
   * Changes the signed-in user's password (the API takes the UserId from the token). 200 `{ userId, userName, accessToken }`
   * on success: the session (and the shell's UserName) is swapped to that full token, which also lifts a restricted session.
   * Failures are 400s whose `title` is the bilingual reason; the session stays as it was.
   */
  changePassword(request: ChangePasswordRequest): Observable<ChangePasswordResponse> {
    return this.http.post<ChangePasswordResponse>(CHANGE_PASSWORD_URL, request).pipe(
      tap((res) => {
        const profile: AuthProfile = { userId: res.userId, userName: res.userName, accessToken: res.accessToken };
        sessionStorage.setItem(AUTH_PROFILE_KEY, JSON.stringify(profile));
        this._profile.set(profile);
      }),
    );
  }

  /** Forgets the user: clears all of session storage (profile and saved list filters). */
  clearSession(): void {
    sessionStorage.clear();
    this._profile.set(null);
  }

  logout(): void {
    this.clearSession();
    void this.router.navigate(['/login']);
  }

  /** After a 401: sign out and come back to the current page after the next login. */
  handleUnauthorized(): void {
    this.clearSession();
    const current = this.router.url;
    if (current.startsWith('/login')) return;
    const returnUrl = current && current !== '/' ? current : undefined;
    void this.router.navigate(['/login'], { queryParams: returnUrl ? { returnUrl } : {} });
  }
}

function readProfile(): AuthProfile | null {
  try {
    const raw = sessionStorage.getItem(AUTH_PROFILE_KEY);
    const p = raw ? (JSON.parse(raw) as Partial<AuthProfile>) : null;
    return p && typeof p.accessToken === 'string' && p.accessToken
      ? { userId: p.userId ?? '', userName: p.userName ?? '', accessToken: p.accessToken }
      : null;
  } catch {
    return null;
  }
}
