import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '@env/environment';

import { MenuGroup, MenuGroupQuery, MenuGroupRequest } from './menu-group.model';

@Injectable({ providedIn: 'root' })
export class MenuGroupService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/menuGroups`;

  getAll(): Observable<MenuGroup[]> {
    return this.http.get<MenuGroup[]>(this.baseUrl);
  }

  query(query: MenuGroupQuery): Observable<MenuGroup[]> {
    return this.http.post<MenuGroup[]>(`${this.baseUrl}/query`, query);
  }

  /** MenuGroupId is a string PK, so it must be URL-encoded. */
  getById(menuGroupId: string): Observable<MenuGroup> {
    return this.http.get<MenuGroup>(`${this.baseUrl}/${encodeURIComponent(menuGroupId)}`);
  }

  create(request: MenuGroupRequest): Observable<MenuGroup> {
    return this.http.post<MenuGroup>(this.baseUrl, request);
  }

  /** PUT carries the key in the body (no route param). */
  update(request: MenuGroupRequest): Observable<void> {
    return this.http.put<void>(this.baseUrl, request);
  }

  delete(menuGroupId: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${encodeURIComponent(menuGroupId)}`);
  }
}
