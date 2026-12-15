import { NgTemplateOutlet } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ConfirmationService, MessageService, SortEvent } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DrawerModule } from 'primeng/drawer';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TableModule, TablePageEvent } from 'primeng/table';
import { TooltipModule } from 'primeng/tooltip';

import { httpErrorMessage } from '../../../core/http-error';
import { PublishStatus, PublishStatusQuery } from '../publish-status.model';
import { PublishStatusService } from '../publish-status.service';

export const FILTERS_KEY = 'publish-status-list-filters';
export const SORT_KEY = 'publish-status-list-sort';
export const PAGE_KEY = 'publish-status-list-page';

interface SortState {
  field: string;
  order: number;
}

interface PageState {
  first: number;
  rows: number;
}

const emptyFilters = (): PublishStatusQuery => ({
  keyword: null,
  isDraft: null,
  isPublished: null,
  isDiscontinued: null,
});

function load<T>(key: string, fallback: T): T {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? { ...fallback, ...(JSON.parse(raw) as T) } : fallback;
  } catch {
    return fallback;
  }
}

@Component({
  selector: 'app-publish-status-list',
  imports: [
    NgTemplateOutlet,
    FormsModule,
    RouterLink,
    ButtonModule,
    DrawerModule,
    InputTextModule,
    SelectModule,
    TableModule,
    TooltipModule,
  ],
  templateUrl: './publish-status-list.html',
  styleUrl: './publish-status-list.scss',
})
export class PublishStatusList implements OnInit {
  private readonly service = inject(PublishStatusService);
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmationService);
  private readonly messages = inject(MessageService);

  readonly statuses = signal<PublishStatus[]>([]);
  readonly loading = signal(false);

  drawerVisible = false;
  filters: PublishStatusQuery = load(FILTERS_KEY, emptyFilters());
  sort: SortState = load(SORT_KEY, { field: 'pkid', order: 1 });
  page: PageState = load(PAGE_KEY, { first: 0, rows: 20 });

  readonly rowsPerPageOptions = [10, 20, 50, 100];

  /** Tri-state options for the bool filters; clearing the select means "no filter". */
  readonly boolOptions = [
    { label: '是', value: true },
    { label: '否', value: false },
  ];

  get activeFilterCount(): number {
    return Object.values(this.filters).filter((v) => v !== null && v !== undefined && v !== '')
      .length;
  }

  ngOnInit(): void {
    this.search(false);
  }

  /** Runs the query; `resetPage` sends the user back to page 1 for new filters. */
  search(resetPage = true): void {
    sessionStorage.setItem(FILTERS_KEY, JSON.stringify(this.filters));
    if (resetPage) {
      this.onPage({ first: 0, rows: this.page.rows });
    }
    this.loading.set(true);
    this.service.query(this.filters).subscribe({
      next: (rows) => {
        this.statuses.set(rows);
        this.loading.set(false);
        this.drawerVisible = false;
      },
      error: (err) => {
        this.loading.set(false);
        this.messages.add({ severity: 'error', summary: '查詢失敗', detail: httpErrorMessage(err) });
      },
    });
  }

  clearFilters(): void {
    this.filters = emptyFilters();
    this.search();
  }

  onSort(event: SortEvent): void {
    this.sort = { field: event.field ?? 'pkid', order: event.order ?? 1 };
    sessionStorage.setItem(SORT_KEY, JSON.stringify(this.sort));
  }

  onPage(event: TablePageEvent): void {
    this.page = { first: event.first, rows: event.rows };
    sessionStorage.setItem(PAGE_KEY, JSON.stringify(this.page));
  }

  add(): void {
    this.router.navigate(['/publish-statuses', 'new']);
  }

  confirmDelete(status: PublishStatus): void {
    const inUse = status.courseCount + status.promotion2Count;
    this.confirm.confirm({
      header: '刪除發布狀態',
      message: `確定要刪除主代碼 <b>${status.pkid}</b>「${status.description}」？${
        inUse > 0
          ? `<br>此狀態仍有課程 ${status.courseCount} 筆、促銷活動 ${status.promotion2Count} 筆使用中，將無法刪除。`
          : ''
      }`,
      icon: 'pi pi-exclamation-triangle',
      acceptButtonProps: { label: '刪除', severity: 'danger' },
      rejectButtonProps: { label: '取消', severity: 'secondary', outlined: true },
      accept: () => this.delete(status),
    });
  }

  private delete(status: PublishStatus): void {
    this.service.delete(status.pkid).subscribe({
      next: () => {
        this.messages.add({ severity: 'success', summary: '已刪除', detail: status.description });
        this.search(false);
      },
      error: (err) =>
        this.messages.add({ severity: 'error', summary: '刪除失敗', detail: httpErrorMessage(err) }),
    });
  }
}
