import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { DialogModule } from 'primeng/dialog';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { catchError, map, of, startWith, switchMap } from 'rxjs';

import { RowAuditEntry } from './row-audit.model';
import { RowAuditService } from './row-audit.service';

type TagSeverity = 'success' | 'info' | 'danger' | 'secondary';

type LoadState =
  { status: 'loading' } | { status: 'error' } | { status: 'loaded'; entries: RowAuditEntry[] };

/** Tag colour per RowAudit.ActionType. */
export function actionSeverity(actionType: string): TagSeverity {
  switch (actionType) {
    case 'Insert':
      return 'success';
    case 'Update':
      return 'info';
    case 'Delete':
      return 'danger';
    default:
      return 'secondary';
  }
}

/**
 * "異動紀錄 History" badge for a page header: shows the record's latest RowAudit row inline and opens
 * a dialog with the full trail on click. Reloads when `tableName` / `pkid` change.
 *
 * Usage: `<app-row-audit-badge tableName="Course" [pkid]="course.pkid" />` right after the page `<h1>`.
 */
@Component({
  selector: 'app-row-audit-badge',
  imports: [DatePipe, DialogModule, TableModule, TagModule],
  templateUrl: './row-audit-badge.html',
  styleUrl: './row-audit-badge.scss',
})
export class RowAuditBadgeComponent {
  private readonly service = inject(RowAuditService);

  /** dbo.RowAudit.TableName, e.g. 'Course'. */
  readonly tableName = input.required<string>();
  /** The record's identity pkid (RowAudit.PrimaryKeyValues). */
  readonly pkid = input.required<number>();

  private readonly state = signal<LoadState>({ status: 'loading' });

  readonly loading = computed(() => this.state().status === 'loading');
  readonly failed = computed(() => this.state().status === 'error');
  /** Newest first, as returned by the API. */
  readonly entries = computed(() => {
    const s = this.state();
    return s.status === 'loaded' ? s.entries : [];
  });
  readonly latest = computed(() => this.entries()[0] ?? null);

  readonly dialogVisible = signal(false);

  protected readonly severity = actionSeverity;

  constructor() {
    const record = computed(() => ({ tableName: this.tableName(), pkid: this.pkid() }));
    toObservable(record)
      .pipe(
        switchMap(({ tableName, pkid }) =>
          this.service.getByRecord(tableName, pkid).pipe(
            map((entries): LoadState => ({ status: 'loaded', entries })),
            catchError(() => of<LoadState>({ status: 'error' })),
            startWith<LoadState>({ status: 'loading' }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((s) => this.state.set(s));
  }

  open(): void {
    this.dialogVisible.set(true);
  }
}
