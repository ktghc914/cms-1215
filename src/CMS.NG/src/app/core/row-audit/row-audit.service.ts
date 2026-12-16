import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '@env/environment';

import { RowAuditEntry } from './row-audit.model';

@Injectable({ providedIn: 'root' })
export class RowAuditService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/rowaudit`;

  /**
   * Audit trail of one record, newest first. `pkid` is the record's identity pkid as the API logs it
   * (also for AppRole / AppUser, whose PK is a string).
   */
  getByRecord(tableName: string, pkid: number): Observable<RowAuditEntry[]> {
    const params = new HttpParams().set('tableName', tableName).set('pkid', pkid);
    return this.http.get<RowAuditEntry[]>(this.baseUrl, { params });
  }
}
