import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { providePrimeNG } from 'primeng/config';
import { Observable, Subject, of, throwError } from 'rxjs';

import { RowAuditBadgeComponent, actionSeverity } from './row-audit-badge';
import { RowAuditEntry } from './row-audit.model';
import { RowAuditService } from './row-audit.service';
import { ROW_AUDIT_TRAIL } from './testing';

describe('RowAuditBadgeComponent', () => {
  let fixture: ComponentFixture<RowAuditBadgeComponent>;
  let service: jasmine.SpyObj<RowAuditService>;

  async function create(
    response: Observable<RowAuditEntry[]> = of(structuredClone(ROW_AUDIT_TRAIL)),
    tableName = 'Course',
    pkid = 123,
  ): Promise<HTMLElement> {
    service.getByRecord.and.returnValue(response);
    fixture = TestBed.createComponent(RowAuditBadgeComponent);
    fixture.componentRef.setInput('tableName', tableName);
    fixture.componentRef.setInput('pkid', pkid);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const text = (el: Element | null) => el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  /** The dialog is appended to <body>, outside the fixture. */
  const dialog = () => document.body.querySelector('.p-dialog');

  async function openDialog(el: HTMLElement): Promise<void> {
    el.querySelector<HTMLButtonElement>('[data-testid=rowAuditBadge]')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    service = jasmine.createSpyObj<RowAuditService>('RowAuditService', ['getByRecord']);
    await TestBed.configureTestingModule({
      imports: [RowAuditBadgeComponent],
      providers: [
        provideNoopAnimations(),
        providePrimeNG(),
        { provide: RowAuditService, useValue: service },
      ],
    }).compileComponents();
  });

  afterEach(() => fixture?.destroy());

  it('loads the trail of the given record', async () => {
    await create(undefined, 'Partner', 7);

    expect(service.getByRecord).toHaveBeenCalledOnceWith('Partner', 7);
  });

  it('shows the bilingual label and the latest record inline', async () => {
    const el = await create();

    const badge = el.querySelector('[data-testid=rowAuditBadge]');
    expect(text(badge)).toContain('異動紀錄 History');
    expect(text(el.querySelector('[data-testid=rowAuditLatest]'))).toBe(
      'Update by alice · 2026-06-04 14:30',
    );
    expect(dialog()).toBeNull();
  });

  it('shows a loading state until the trail arrives', async () => {
    const pending = new Subject<RowAuditEntry[]>();
    const el = await create(pending);

    expect(text(el.querySelector('[data-testid=rowAuditLatest]'))).toBe('載入中…');

    pending.next([ROW_AUDIT_TRAIL[2]]);
    fixture.detectChanges();
    expect(text(el.querySelector('[data-testid=rowAuditLatest]'))).toBe(
      'Insert by alice · 2026-06-01 09:00',
    );
  });

  it('opens a dialog listing the full trail, newest first', async () => {
    const el = await create();

    await openDialog(el);

    expect(text(dialog()!.querySelector('.p-dialog-title'))).toBe('異動紀錄 History');
    const rows = Array.from(dialog()!.querySelectorAll('[data-testid=rowAuditRow]'));
    expect(rows.length).toBe(3);
    const cells = rows.map((r) => Array.from(r.querySelectorAll('td')).map(text));
    expect(cells).toEqual([
      ['2026-06-04 14:30:00', 'alice', 'Update', 'Title,Hours'],
      ['2026-06-02 10:15:05', 'bob', 'Update', 'Hours'],
      ['2026-06-01 09:00:00', 'alice', 'Insert', 'Python 入門'],
    ]);
    expect(service.getByRecord).toHaveBeenCalledTimes(1);
  });

  it('renders the "no history" state on the badge and in the dialog when the trail is empty', async () => {
    const el = await create(of([]));

    expect(text(el.querySelector('[data-testid=rowAuditLatest]'))).toBe('尚無紀錄 No history');

    await openDialog(el);
    expect(text(dialog()!.querySelector('[data-testid=rowAuditEmpty]'))).toContain(
      '尚無異動紀錄 No history yet',
    );
    expect(dialog()!.querySelector('[data-testid=rowAuditRow]')).toBeNull();
  });

  it('shows an unavailable state when the request fails', async () => {
    const el = await create(throwError(() => new Error('boom')));

    expect(text(el.querySelector('[data-testid=rowAuditLatest]'))).toBe('無法載入 Unavailable');
    await openDialog(el);
    expect(dialog()!.querySelector('[data-testid=rowAuditError]')).not.toBeNull();
  });

  it('reloads when the record changes', async () => {
    await create();
    service.getByRecord.and.returnValue(of([]));

    fixture.componentRef.setInput('pkid', 124);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(service.getByRecord).toHaveBeenCalledWith('Course', 124);
    expect(text(fixture.nativeElement.querySelector('[data-testid=rowAuditLatest]'))).toBe(
      '尚無紀錄 No history',
    );
  });

  it('maps action types to tag colours', () => {
    expect(actionSeverity('Insert')).toBe('success');
    expect(actionSeverity('Update')).toBe('info');
    expect(actionSeverity('Delete')).toBe('danger');
    expect(actionSeverity('Other')).toBe('secondary');
  });
});
