import { DecimalPipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { MessageService } from 'primeng/api';
import { DatePickerModule } from 'primeng/datepicker';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';

import { toIsoDate } from '../../../core/date.util';
import { toastHttpError } from '../../../core/http-error';
import {
  TokenUsageFilters,
  TokenUsageReport,
} from '../token-report.model';
import { TokenReportService } from '../token-report.service';

interface ReportFilters {
  from: Date | null;
  to: Date | null;
  userId: string | null;
  project: string | null;
  model: string | null;
}

/** First and last day of the current month. */
function currentMonth(): { from: Date; to: Date } {
  const now = new Date();
  return {
    from: new Date(now.getFullYear(), now.getMonth(), 1),
    to: new Date(now.getFullYear(), now.getMonth() + 1, 0),
  };
}

/** Agent Token Usage: read-only Admin report of dbo.TokenUsageDaily. No detail / form / delete / row audit (ADR 0001). */
@Component({
  selector: 'app-token-report-list',
  imports: [DecimalPipe, FormsModule, DatePickerModule, SelectModule, TableModule, TagModule],
  templateUrl: './token-report-list.html',
  styleUrl: './token-report-list.scss',
})
export class TokenReportList implements OnInit {
  private readonly service = inject(TokenReportService);
  private readonly messages = inject(MessageService);

  readonly report = signal<TokenUsageReport | null>(null);
  readonly filterOptions = signal<TokenUsageFilters>({ userIds: [], projects: [], models: [] });
  readonly loading = signal(false);

  /** The latest query; a new search cancels it so a slow, stale response can never overwrite a newer one. */
  private inFlight?: Subscription;

  filters: ReportFilters = { ...currentMonth(), userId: null, project: null, model: null };

  ngOnInit(): void {
    this.service.filters().subscribe({
      next: (options) => this.filterOptions.set(options),
      error: (err) => toastHttpError(this.messages, '載入篩選條件失敗', err),
    });
    this.search();
  }

  /** Runs the query for the current filters. */
  search(): void {
    this.inFlight?.unsubscribe();
    this.loading.set(true);
    this.inFlight = this.service
      .daily({
        from: toIsoDate(this.filters.from),
        to: toIsoDate(this.filters.to),
        userId: this.filters.userId,
        project: this.filters.project,
        model: this.filters.model,
      })
      .subscribe({
        next: (report) => {
          this.report.set(report);
          this.loading.set(false);
        },
        error: (err) => {
          this.loading.set(false);
          toastHttpError(this.messages, '查詢失敗', err);
        },
      });
  }
}
