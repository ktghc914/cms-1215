import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '@env/environment';

import { AppUserLookup } from '../features/app-roles/app-role.model';
import { PartnerLookup } from '../features/partners/partner.model';
import { PublishStatusLookup } from '../features/publish-statuses/publish-status.model';

/** Slim lookup lists for FK / n-n pickers (GET /api/lookups/{plural}). */
@Injectable({ providedIn: 'root' })
export class LookupService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/lookups`;

  appUsers(): Observable<AppUserLookup[]> {
    return this.http.get<AppUserLookup[]>(`${this.baseUrl}/appUsers`);
  }

  /** For Course / Promotion2 FK dropdowns; ordered by pkid. */
  publishStatuses(): Observable<PublishStatusLookup[]> {
    return this.http.get<PublishStatusLookup[]>(`${this.baseUrl}/publishStatuses`);
  }

  /** For Course / Certification / PartnerCourseGroup / Promotion2 FK dropdowns; ordered by DisplayOrder, Name. */
  partners(): Observable<PartnerLookup[]> {
    return this.http.get<PartnerLookup[]>(`${this.baseUrl}/partners`);
  }
}

/** Display label used for AppUser options and chips. */
export function appUserLabel(user: AppUserLookup): string {
  return `${user.userName} (${user.userId})`;
}
