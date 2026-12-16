import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '@env/environment';

import { AppUserLookup } from '../features/app-roles/app-role.model';
import { AppRoleLookup } from '../features/app-users/app-user.model';
import { CourseGroupLookup } from '../features/course-groups/course-group.model';
import { CertificationLookup, JobCategoryLookup } from '../features/courses/course.model';
import {
  PromotionLookup,
  TrainingCenterLookup,
} from '../features/featured-promo-items/featured-promo-item.model';
import { MenuGroupLookup } from '../features/menu-items/menu-item.model';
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

  /** For the AppUser n-n picker (AppUserRole); ordered by roleName. */
  appRoles(): Observable<AppRoleLookup[]> {
    return this.http.get<AppRoleLookup[]>(`${this.baseUrl}/appRoles`);
  }

  /** For Course / Promotion2 FK dropdowns; ordered by pkid. */
  publishStatuses(): Observable<PublishStatusLookup[]> {
    return this.http.get<PublishStatusLookup[]>(`${this.baseUrl}/publishStatuses`);
  }

  /** For Course / Certification / PartnerCourseGroup / Promotion2 FK dropdowns; ordered by DisplayOrder, Name. */
  partners(): Observable<PartnerLookup[]> {
    return this.http.get<PartnerLookup[]>(`${this.baseUrl}/partners`);
  }

  /**
   * For Course / PartnerCourseGroup FK dropdowns; ordered by Description.
   * ~215 rows: use `[filter]="true"` + `[virtualScroll]="true" [virtualScrollItemSize]="43"`.
   */
  courseGroups(): Observable<CourseGroupLookup[]> {
    return this.http.get<CourseGroupLookup[]>(`${this.baseUrl}/courseGroups`);
  }

  /** For the Course n-n picker (CourseInCertification); title is RTRIM'd, ordered by title. */
  certifications(): Observable<CertificationLookup[]> {
    return this.http.get<CertificationLookup[]>(`${this.baseUrl}/certifications`);
  }

  /** For the Course n-n picker (CourseJobCategories); ordered by description. */
  jobCategories(): Observable<JobCategoryLookup[]> {
    return this.http.get<JobCategoryLookup[]>(`${this.baseUrl}/jobCategories`);
  }

  /** FeaturedPromoItem tabs; ordered by DisplayOrder. */
  trainingCenters(): Observable<TrainingCenterLookup[]> {
    return this.http.get<TrainingCenterLookup[]>(`${this.baseUrl}/trainingCenters`);
  }

  /** Up to 20 Promotion2 rows whose PromoCode contains `keyword` (1000+ rows: searched, never listed). */
  promotions(keyword: string): Observable<PromotionLookup[]> {
    return this.http.get<PromotionLookup[]>(`${this.baseUrl}/promotions`, {
      params: new HttpParams().set('keyword', keyword),
    });
  }

  /** Resolves an exact PromoCode; errors with 404 when there is none. */
  promotionByCode(code: string): Observable<PromotionLookup> {
    return this.http.get<PromotionLookup>(`${this.baseUrl}/promotions/byCode`, {
      params: new HttpParams().set('code', code),
    });
  }

  /** For the MenuItem group filter / select; ordered by SortOrder. */
  menuGroups(): Observable<MenuGroupLookup[]> {
    return this.http.get<MenuGroupLookup[]>(`${this.baseUrl}/menuGroups`);
  }
}

/** Display label used for AppUser options and chips. */
export function appUserLabel(user: AppUserLookup): string {
  return `${user.userName} (${user.userId})`;
}

/** Display label used for AppRole options and chips. */
export function appRoleLabel(role: AppRoleLookup): string {
  return `${role.roleName} (${role.roleId})`;
}
