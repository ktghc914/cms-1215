import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '@env/environment';

import { MenuAuthorization, MenuAuthorizationRequest } from './menu-authorization.model';

/** 選單權限: GET / PUT /api/menuAuthorization/{roleId} (Admin only). */
@Injectable({ providedIn: 'root' })
export class MenuAuthorizationService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/menuAuthorization`;

  get(roleId: string): Observable<MenuAuthorization> {
    return this.http.get<MenuAuthorization>(`${this.baseUrl}/${encodeURIComponent(roleId)}`);
  }

  /** Replaces the role's whole grant set. */
  save(roleId: string, menuItemIds: string[]): Observable<void> {
    const body: MenuAuthorizationRequest = { menuItemIds };
    return this.http.put<void>(`${this.baseUrl}/${encodeURIComponent(roleId)}`, body);
  }
}
