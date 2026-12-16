import { Provider } from '@angular/core';
import { ComponentFixture } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { of } from 'rxjs';

import { RowAuditBadgeComponent } from './row-audit-badge';
import { RowAuditEntry } from './row-audit.model';
import { RowAuditService } from './row-audit.service';

/** A Course's trail, newest first (as the API returns it). */
export const ROW_AUDIT_TRAIL: RowAuditEntry[] = [
  {
    dateTime: '2026-06-04T14:30:00',
    userName: 'alice',
    actionType: 'Update',
    actionDesc: 'Title,Hours',
  },
  { dateTime: '2026-06-02T10:15:05', userName: 'bob', actionType: 'Update', actionDesc: 'Hours' },
  {
    dateTime: '2026-06-01T09:00:00',
    userName: 'alice',
    actionType: 'Insert',
    actionDesc: 'Python 入門',
  },
];

/** For page specs: the badge in the page header gets an empty trail without HTTP. */
export function provideRowAuditStub(entries: RowAuditEntry[] = []): Provider {
  return {
    provide: RowAuditService,
    useValue: { getByRecord: () => of(structuredClone(entries)) },
  };
}

/** The inputs of the page's 異動紀錄 badge, or null when the page does not render one. */
export function rowAuditBadgeInputs(
  fixture: ComponentFixture<unknown>,
): { tableName: string; pkid: number } | null {
  const de = fixture.debugElement.query(By.directive(RowAuditBadgeComponent));
  if (!de) return null;
  const badge = de.componentInstance as RowAuditBadgeComponent;
  return { tableName: badge.tableName(), pkid: badge.pkid() };
}
