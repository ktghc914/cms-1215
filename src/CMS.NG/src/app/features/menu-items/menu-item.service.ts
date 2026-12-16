import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '@env/environment';

import { MenuItem, MenuItemQuery, MenuItemRequest } from './menu-item.model';

@Injectable({ providedIn: 'root' })
export class MenuItemService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/menuItems`;

  getAll(): Observable<MenuItem[]> {
    return this.http.get<MenuItem[]>(this.baseUrl);
  }

  query(query: MenuItemQuery): Observable<MenuItem[]> {
    return this.http.post<MenuItem[]>(`${this.baseUrl}/query`, query);
  }

  /** MenuItemId is a string PK, so it must be URL-encoded. */
  getById(menuItemId: string): Observable<MenuItem> {
    return this.http.get<MenuItem>(`${this.baseUrl}/${encodeURIComponent(menuItemId)}`);
  }

  create(request: MenuItemRequest): Observable<MenuItem> {
    return this.http.post<MenuItem>(this.baseUrl, request);
  }

  /** PUT carries the key in the body (no route param). */
  update(request: MenuItemRequest): Observable<void> {
    return this.http.put<void>(this.baseUrl, request);
  }

  delete(menuItemId: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${encodeURIComponent(menuItemId)}`);
  }
}
