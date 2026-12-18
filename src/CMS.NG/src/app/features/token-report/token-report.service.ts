import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '@env/environment';

import { TokenReportQuery, TokenUsageFilters, TokenUsageReport } from './token-report.model';
import { TokenSummary } from './token-summary.model';

/** Agent token usage report: GET /api/TokenReport/daily, /summary and /filters (Admin only, read-only). */
@Injectable({ providedIn: 'root' })
export class TokenReportService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/TokenReport`;

  daily(query: TokenReportQuery): Observable<TokenUsageReport> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) {
      if (value) params = params.set(key, value);
    }
    return this.http.get<TokenUsageReport>(`${this.baseUrl}/daily`, { params });
  }

  /** Dashboard summary: the current window against the one before it. Empty / null query values are not sent. */
  summary(query: TokenReportQuery): Observable<TokenSummary> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) {
      if (value) params = params.set(key, value);
    }
    return this.http.get<TokenSummary>(`${this.baseUrl}/summary`, { params });
  }

  filters(): Observable<TokenUsageFilters> {
    return this.http.get<TokenUsageFilters>(`${this.baseUrl}/filters`);
  }
}
