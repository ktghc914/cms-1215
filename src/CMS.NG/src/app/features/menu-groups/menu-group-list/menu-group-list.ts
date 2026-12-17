import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ConfirmationService, MessageService, SortEvent } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DrawerModule } from 'primeng/drawer';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TableModule, TablePageEvent } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { TooltipModule } from 'primeng/tooltip';

import { toastHttpError } from '../../../core/http-error';
import { MenuService } from '../../../core/menu/menu.service';
import { zhEnLabel } from '../../../core/menu/menu.model';
import { MenuGroup, MenuGroupQuery } from '../menu-group.model';
import { MenuGroupService } from '../menu-group.service';

export const FILTERS_KEY = 'menu-group-list-filters';
export const SORT_KEY = 'menu-group-list-sort';
export const PAGE_KEY = 'menu-group-list-page';

interface SortState {
  field: string;
  order: number;
}

interface PageState {
  first: number;
  rows: number;
}

const emptyFilters = (): MenuGroupQuery => ({ keyword: null, isActive: null });

function load<T>(key: string, fallback: T): T {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? { ...fallback, ...(JSON.parse(raw) as T) } : fallback;
  } catch {
    return fallback;
  }
}

@Component({
  selector: 'app-menu-group-list',
  imports: [
    FormsModule,
    RouterLink,
    ButtonModule,
    DrawerModule,
    InputTextModule,
    SelectModule,
    TableModule,
    TagModule,
    TooltipModule,
  ],
  templateUrl: './menu-group-list.html',
  styleUrl: './menu-group-list.scss',
})
export class MenuGroupList implements OnInit {
  private readonly service = inject(MenuGroupService);
  private readonly menu = inject(MenuService);
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmationService);
  private readonly messages = inject(MessageService);

  readonly groups = signal<MenuGroup[]>([]);
  readonly loading = signal(false);

  drawerVisible = false;
  filters: MenuGroupQuery = load(FILTERS_KEY, emptyFilters());
  sort: SortState = load(SORT_KEY, { field: 'sortOrder', order: 1 });
  page: PageState = load(PAGE_KEY, { first: 0, rows: 20 });

  readonly rowsPerPageOptions = [10, 20, 50, 100];
  readonly isActiveOptions = [
    { pkid: true, label: '啟用' },
    { pkid: false, label: '停用' },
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
      next: (groups) => {
        this.groups.set(groups);
        this.loading.set(false);
        this.drawerVisible = false;
      },
      error: (err) => {
        this.loading.set(false);
        toastHttpError(this.messages, '查詢失敗', err);
      },
    });
  }

  clearFilters(): void {
    this.filters = emptyFilters();
    this.search();
  }

  onSort(event: SortEvent): void {
    this.sort = { field: event.field ?? 'sortOrder', order: event.order ?? 1 };
    sessionStorage.setItem(SORT_KEY, JSON.stringify(this.sort));
  }

  onPage(event: TablePageEvent): void {
    this.page = { first: event.first, rows: event.rows };
    sessionStorage.setItem(PAGE_KEY, JSON.stringify(this.page));
  }

  add(): void {
    void this.router.navigate(['/menu-groups', 'new']);
  }

  confirmDelete(group: MenuGroup): void {
    this.confirm.confirm({
      header: '刪除選單群組',
      message: `確定要刪除選單群組「${zhEnLabel(group)}（${group.menuGroupId}）」嗎？${
        group.itemCount > 0
          ? `此群組仍有 ${group.itemCount} 個選單項目，需先移除項目才能刪除；可改為停用。`
          : ''
      }`,
      icon: 'pi pi-exclamation-triangle',
      acceptButtonProps: { label: '刪除', severity: 'danger' },
      rejectButtonProps: { label: '取消', severity: 'secondary', outlined: true },
      accept: () => this.delete(group),
    });
  }

  private delete(group: MenuGroup): void {
    this.service.delete(group.menuGroupId).subscribe({
      next: () => {
        this.messages.add({ severity: 'success', summary: '已刪除', detail: group.menuGroupId });
        this.menu.reload();
        this.search(false);
      },
      // 409 while the group has items: the API title carries the item count.
      error: (err) => toastHttpError(this.messages, '刪除失敗', err),
    });
  }
}
