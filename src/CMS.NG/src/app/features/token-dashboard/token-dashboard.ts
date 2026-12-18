import { DecimalPipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import type { ChartData, ChartOptions } from 'chart.js';
import { Subscription } from 'rxjs';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { UIChart } from 'primeng/chart';
import { DatePickerModule } from 'primeng/datepicker';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';

import { parseIsoDate, toIsoDate } from '../../core/date.util';
import { toastHttpError } from '../../core/http-error';
import { TokenUsageFilters } from '../token-report/token-report.model';
import { TokenReportService } from '../token-report/token-report.service';
import { TokenSummary, TokenSummaryEntry, TokenSummaryWindow } from '../token-report/token-summary.model';
import {
  DashboardState,
  ErrorPanel,
  PRICE_COMMAND,
  axisLabel,
  changeCells,
  errorPanel,
  headline,
  money,
  rangeProblem,
  sharePercent,
  stateOf,
  windowLabels,
} from './token-dashboard.logic';

interface DashboardFilters {
  from: Date | null;
  to: Date | null;
  userId: string | null;
  project: string | null;
  model: string | null;
}

const CURRENT_COLOR = '#2563eb';
const PREVIOUS_COLOR = '#94a3b8';

/**
 * Token dashboard: the last 7 days of agent token cost against the 7 before, by model and project.
 * Read-only and Admin only (the API refuses everyone else). The first load sends no dates; the pickers are then
 * filled from the window the API chose. All wording rules live in `token-dashboard.logic.ts`.
 */
@Component({
  selector: 'app-token-dashboard',
  imports: [
    DecimalPipe,
    FormsModule,
    RouterLink,
    ButtonModule,
    DatePickerModule,
    SelectModule,
    SkeletonModule,
    UIChart,
  ],
  templateUrl: './token-dashboard.html',
  styleUrl: './token-dashboard.scss',
})
export class TokenDashboard implements OnInit {
  private readonly service = inject(TokenReportService);
  private readonly messages = inject(MessageService);

  readonly summary = signal<TokenSummary | null>(null);
  readonly loading = signal(false);
  readonly error = signal<ErrorPanel | null>(null);
  readonly rangeMessage = signal<string | null>(null);
  readonly filterOptions = signal<TokenUsageFilters>({ userIds: [], projects: [], models: [] });

  /** The latest request; a new one cancels it so a slow, stale response can never overwrite a newer one. */
  private inFlight?: Subscription;

  filters: DashboardFilters = { from: null, to: null, userId: null, project: null, model: null };

  readonly priceCommand = PRICE_COMMAND;
  readonly money = money;
  readonly changeCells = changeCells;

  readonly state = computed<DashboardState | null>(() => {
    const s = this.summary();
    return s ? stateOf(s) : null;
  });

  /** The project / model filters the current summary was loaded with; the headline's wording depends on them. */
  private readonly applied = signal<{ project: string | null; model: string | null }>({ project: null, model: null });

  readonly headlineText = computed(() => {
    const s = this.summary();
    return s ? headline(s, this.applied()) : '';
  });

  readonly labels = computed(() => {
    const s = this.summary();
    return s ? windowLabels(s) : null;
  });

  /** First load: nothing to show yet. Reload: the old content stays, dimmed. */
  readonly firstLoad = computed(() => this.loading() && this.summary() === null && this.error() === null);

  /** Models without a price in either window, with the earliest date and the row counts, for the banner. */
  readonly unpriced = computed(() => {
    const s = this.summary();
    if (!s) return null;
    const rows = s.current.noPriceRows + s.previous.noPriceRows;
    if (rows === 0) return null;

    const byName = new Map<string, { model: string; earliestDate: string }>();
    for (const m of [...s.current.unpricedModels, ...s.previous.unpricedModels]) {
      const key = m.model.toLowerCase();
      const known = byName.get(key);
      if (!known || m.earliestDate < known.earliestDate) byName.set(key, { ...m });
    }
    return {
      current: s.current.noPriceRows,
      previous: s.previous.noPriceRows,
      models: [...byName.values()].sort((a, b) => (a.model < b.model ? -1 : a.model > b.model ? 1 : 0)),
    };
  });

  readonly totalTokens = computed(() => {
    const w = this.summary()?.current;
    return w ? w.inputTokens + w.cacheWriteTokens + w.cacheReadTokens + w.outputTokens : 0;
  });

  /** Two lines: today's solid line and, when there is history, the previous window dashed and aligned by day offset. */
  readonly chartData = computed<ChartData<'line'>>(() => {
    const s = this.summary();
    if (!s) return { labels: [], datasets: [] };

    const todayIndex = s.current.daily.findIndex((d) => d.date === s.today);
    const datasets: ChartData<'line'>['datasets'] = [
      {
        label: `Current (${s.current.from} to ${s.current.to})`,
        data: s.current.daily.map((d) => d.cost),
        borderColor: CURRENT_COLOR,
        backgroundColor: CURRENT_COLOR,
        tension: 0.2,
        spanGaps: false,
        // Today is still being reported: draw its point hollow.
        pointBackgroundColor: s.current.daily.map((_, i) => (i === todayIndex ? '#ffffff' : CURRENT_COLOR)),
        pointBorderColor: CURRENT_COLOR,
        pointRadius: 4,
      },
    ];
    if (s.hasHistory && s.previous.daily.length > 0) {
      datasets.push({
        label: `Previous (${s.previous.from} to ${s.previous.to})`,
        data: s.previous.daily.map((d) => d.cost),
        borderColor: PREVIOUS_COLOR,
        backgroundColor: PREVIOUS_COLOR,
        borderDash: [6, 4],
        tension: 0.2,
        spanGaps: false,
        pointRadius: 3,
      });
    }
    return { labels: s.current.daily.map((d) => axisLabel(d.date)), datasets };
  });

  readonly chartOptions = computed<ChartOptions<'line'>>(() => {
    const s = this.summary();
    return {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        y: { beginAtZero: true, ticks: { callback: (value) => money(Number(value)) } },
        x: { title: { display: false } },
      },
      plugins: {
        legend: { position: 'bottom' },
        tooltip: {
          callbacks: {
            // Both dates, so the dashed point is readable on its own.
            title: (items) => {
              const i = items[0]?.dataIndex ?? 0;
              const now = s?.current.daily[i]?.date ?? '';
              const before = s?.previous.daily[i]?.date;
              return before ? `${now} (previous: ${before})` : now;
            },
            label: (item) =>
              item.parsed.y === null || item.parsed.y === undefined
                ? `${item.dataset.label}: no price`
                : `${item.dataset.label}: ${money(item.parsed.y)}`,
          },
        },
      },
    };
  });

  readonly chartLabel = computed(() => {
    const s = this.summary();
    return s
      ? `Daily cost, ${s.current.from} to ${s.current.to}${s.hasHistory ? `, against ${s.previous.from} to ${s.previous.to}` : ''}`
      : 'Daily cost';
  });

  ngOnInit(): void {
    this.service.filters().subscribe({
      next: (options) => this.filterOptions.set(options),
      error: (err) => toastHttpError(this.messages, '載入篩選條件失敗', err),
    });
    this.load(false);
  }

  /** A date picker changed. Clearing either date goes back to the default window; otherwise both dates are sent. */
  onDateChange(): void {
    if (!this.filters.from || !this.filters.to) {
      this.filters.from = null;
      this.filters.to = null;
      this.rangeMessage.set(null);
      this.load(false);
      return;
    }
    const problem = rangeProblem(this.filters.from, this.filters.to);
    this.rangeMessage.set(problem);
    if (!problem) this.load(true);
  }

  /** A user / project / model filter changed: keep the dates that are on screen. */
  onFilterChange(): void {
    if (this.rangeMessage()) return;
    this.load(!!this.filters.from && !!this.filters.to);
  }

  retry(): void {
    this.load(!this.rangeMessage() && !!this.filters.from && !!this.filters.to);
  }

  /** Share of the current window's priced cost, for an entry's inline bar. */
  barWidth(entry: TokenSummaryEntry): number {
    return sharePercent(entry, this.summary()?.current.cost ?? null);
  }

  /** True when part of a window is unpriced, so its sum is a floor and is marked. */
  partial(window: TokenSummaryWindow): boolean {
    return window.noPriceRows > 0 && window.cost !== null;
  }

  private load(sendDates: boolean): void {
    this.inFlight?.unsubscribe();
    this.loading.set(true);
    this.error.set(null);
    this.inFlight = this.service
      .summary({
        from: sendDates ? toIsoDate(this.filters.from) : null,
        to: sendDates ? toIsoDate(this.filters.to) : null,
        userId: this.filters.userId,
        project: this.filters.project,
        model: this.filters.model,
      })
      .subscribe({
        next: (summary) => {
          this.applied.set({ project: this.filters.project, model: this.filters.model });
          this.summary.set(summary);
          // Show the window the API actually used (the default one on the first load).
          this.filters.from = parseIsoDate(summary.current.from);
          this.filters.to = parseIsoDate(summary.current.to);
          this.loading.set(false);
        },
        error: (err) => {
          this.summary.set(null);   // never leave the previous numbers beside an error
          this.error.set(errorPanel(err));
          this.loading.set(false);
          toastHttpError(this.messages, '載入儀表板失敗', err);
        },
      });
  }
}
