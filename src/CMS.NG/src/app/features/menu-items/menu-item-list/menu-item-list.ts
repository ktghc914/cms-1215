import { Component, OnInit, inject, input, signal } from '@angular/core';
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
import { LookupService } from '../../../core/lookup.service';
import { zhEnLabel } from '../../../core/menu/menu.model';
import { MenuService } from '../../../core/menu/menu.service';
import { MenuGroupLookup, MenuItem, MenuItemQuery } from '../menu-item.model';
import { MenuItemService } from '../menu-item.service';

export const FILTERS_KEY = 'menu-item-list-filters';
export const SORT_KEY = 'menu-item-list-sort';
export const PAGE_KEY = 'menu-item-list-page';

interface SortState {
  field: string | null;
  order: number;
}

interface PageState {
  first: number;
  rows: number;
}

const emptyFilters = (): MenuItemQuery => ({ keyword: null, menuGroupId: null, isActive: null });

function load<T>(key: string, fallback: T): T {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? { ...fallback, ...(JSON.parse(raw) as T) } : fallback;
  } catch {
    return fallback;
  }
}

@Component({
  selector: 'app-menu-item-list',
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
  templateUrl: './menu-item-list.html',
  styleUrl: './menu-item-list.scss',
})
export class MenuItemList implements OnInit {
  private readonly service = inject(MenuItemService);
  private readonly lookups = inject(LookupService);
  private readonly menu = inject(MenuService);
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmationService);
  private readonly messages = inject(MessageService);
  protected readonly zhEnLabel = zhEnLabel;

  /** `?menuGroupId=` (from the MenuGroup list / detail): replaces the saved filters with just that group. */
  readonly menuGroupId = input<string>();

  readonly items = signal<MenuItem[]>([]);
  readonly loading = signal(false);
  readonly groups = signal<MenuGroupLookup[]>([]);

  drawerVisible = false;
  filters: MenuItemQuery = load(FILTERS_KEY, emptyFilters());
  /** No client sort by default: the API orders by group SortOrder, then item SortOrder. */
  sort: SortState = load<SortState>(SORT_KEY, { field: null, order: 1 });
  page: PageState = load(PAGE_KEY, { first: 0, rows: 20 });

  readonly rowsPerPageOptions = [10, 20, 50, 100];
  readonly activeOptions = [
    { value: true, label: '啟用' },
    { value: false, label: '停用' },
  ];

  /** `{ value, label }[]` options for the group filter, labelled `中文 English`. */
  get groupOptions(): { value: string; label: string }[] {
    return this.groups().map((g) => ({ value: g.menuGroupId, label: zhEnLabel(g) }));
  }

  get activeFilterCount(): number {
    return Object.values(this.filters).filter((v) => v !== null && v !== undefined && v !== '')
      .length;
  }

  ngOnInit(): void {
    const groupId = this.menuGroupId()?.trim();
    if (groupId) {
      this.filters = { ...emptyFilters(), menuGroupId: groupId };
      this.page = { ...this.page, first: 0 };
    }
    this.lookups.menuGroups().subscribe({
      next: (groups) => this.groups.set(groups),
      error: () => this.groups.set([]),
    });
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
      next: (items) => {
        this.items.set(items);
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
    this.sort = { field: event.field ?? null, order: event.order ?? 1 };
    sessionStorage.setItem(SORT_KEY, JSON.stringify(this.sort));
  }

  onPage(event: TablePageEvent): void {
    this.page = { first: event.first, rows: event.rows };
    sessionStorage.setItem(PAGE_KEY, JSON.stringify(this.page));
  }

  add(): void {
    void this.router.navigate(['/menu-items', 'new']);
  }

  confirmDelete(item: MenuItem): void {
    this.confirm.confirm({
      header: '刪除選單項目',
      message: `確定要刪除選單項目「${zhEnLabel(item)}（${item.menuItemId}）」嗎？${
        item.grantCount > 0 ? `此項目仍有 ${item.grantCount} 筆角色授權，需先移除授權才能刪除。` : ''
      }`,
      icon: 'pi pi-exclamation-triangle',
      acceptButtonProps: { label: '刪除', severity: 'danger' },
      rejectButtonProps: { label: '取消', severity: 'secondary', outlined: true },
      accept: () => this.delete(item),
    });
  }

  private delete(item: MenuItem): void {
    this.service.delete(item.menuItemId).subscribe({
      next: () => {
        this.messages.add({ severity: 'success', summary: '已刪除', detail: item.menuItemId });
        this.menu.reload();
        this.search(false);
      },
      error: (err) => toastHttpError(this.messages, '刪除失敗', err),
    });
  }
}
