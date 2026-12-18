import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '@env/environment';

import { AppUser, AppUserCreated, AppUserQuery, AppUserRequest, ResetPasswordResult } from './app-user.model';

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

  create(request: AppUserRequest): Observable<AppUserCreated> {
    return this.http.post<AppUserCreated>(this.baseUrl, request);
  }

  /** PUT carries the key in the body (no route param). */
  update(request: AppUserRequest): Observable<void> {
    return this.http.put<void>(this.baseUrl, request);
  }

  delete(userId: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${encodeURIComponent(userId)}`);
  }

  /**
   * Admin only: resets the user's password to a new one-time password, returned once in the response.
   * Only the UserId is sent; no hash is ever returned.
   */
  resetPassword(userId: string): Observable<ResetPasswordResult> {
    return this.http.post<ResetPasswordResult>(RESET_PASSWORD_URL, { userId });
  }
}
