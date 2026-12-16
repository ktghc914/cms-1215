import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '@env/environment';

import { AppUser, AppUserQuery, AppUserRequest } from './app-user.model';

export const RESET_PASSWORD_URL = `${environment.apiBaseUrl}/Auth/reset-password`;

@Injectable({ providedIn: 'root' })
export class AppUserService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/appUsers`;

  getAll(): Observable<AppUser[]> {
    return this.http.get<AppUser[]>(this.baseUrl);
  }

  query(query: AppUserQuery): Observable<AppUser[]> {
    return this.http.post<AppUser[]>(`${this.baseUrl}/query`, query);
  }

  /** UserId is a string PK (e-mail), so it must be URL-encoded. */
  getById(userId: string): Observable<AppUser> {
    return this.http.get<AppUser>(`${this.baseUrl}/${encodeURIComponent(userId)}`);
  }

  create(request: AppUserRequest): Observable<AppUser> {
    return this.http.post<AppUser>(this.baseUrl, request);
  }

  /** PUT carries the key in the body (no route param). */
  update(request: AppUserRequest): Observable<void> {
    return this.http.put<void>(this.baseUrl, request);
  }

  delete(userId: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${encodeURIComponent(userId)}`);
  }

  /**
   * Admin only: resets the user's password to the system default (the API reads it from SysConfig).
   * Only the UserId is sent; no password or hash is sent or returned (204).
   */
  resetPassword(userId: string): Observable<void> {
    return this.http.post<void>(RESET_PASSWORD_URL, { userId });
  }
}
