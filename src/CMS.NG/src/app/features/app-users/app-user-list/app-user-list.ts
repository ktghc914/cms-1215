import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ConfirmationService, MessageService, SortEvent } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { DrawerModule } from 'primeng/drawer';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TableModule, TablePageEvent } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { TooltipModule } from 'primeng/tooltip';

import { parseIsoDate, toIsoDate } from '../../../core/date.util';
import { httpErrorMessage } from '../../../core/http-error';
import { LookupService, appRoleLabel } from '../../../core/lookup.service';
import { AppRoleLookup, AppUser, AppUserQuery } from '../app-user.model';
import { AppUserService } from '../app-user.service';

export const FILTERS_KEY = 'app-user-list-filters';
export const SORT_KEY = 'app-user-list-sort';
export const PAGE_KEY = 'app-user-list-page';

interface SortState {
  field: string;
  order: number;
}

interface PageState {
  first: number;
  rows: number;
}

interface Option<T> {
  pkid: T;
  label: string;
}

const emptyFilters = (): AppUserQuery => ({
  keyword: null,
  isActive: null,
  roleId: null,
  passwordUpdatedFrom: null,
  passwordUpdatedTo: null,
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
  selector: 'app-app-user-list',
  imports: [
    DatePipe,
    FormsModule,
    RouterLink,
    ButtonModule,
    DatePickerModule,
    DrawerModule,
    InputTextModule,
    SelectModule,
    TableModule,
    TagModule,
    TooltipModule,
  ],
  templateUrl: './app-user-list.html',
  styleUrl: './app-user-list.scss',
})
export class AppUserList implements OnInit {
  private readonly service = inject(AppUserService);
  private readonly lookups = inject(LookupService);
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmationService);
  private readonly messages = inject(MessageService);

  /** Query param (e.g. /app-users?roleId=Admin); replaces the saved filters. */
  readonly roleId = input<string>();

  readonly users = signal<AppUser[]>([]);
  readonly loading = signal(false);
  readonly roles = signal<AppRoleLookup[]>([]);

  readonly isActiveOptions: Option<boolean>[] = [
    { pkid: true, label: '啟用' },
    { pkid: false, label: '停用' },
  ];

  drawerVisible = false;
  filters: AppUserQuery = load(FILTERS_KEY, emptyFilters());
  /** p-datepicker models for the PasswordUpdatedTime range; converted to 'yyyy-MM-dd' in search(). */
  dates: { from: Date | null; to: Date | null } = this.datesFromFilters();
  sort: SortState = load(SORT_KEY, { field: 'pkid', order: -1 });
  page: PageState = load(PAGE_KEY, { first: 0, rows: 20 });

  readonly rowsPerPageOptions = [10, 20, 50, 100];

  /** Mapped `{ pkid, label }[]` options for the role filter select. */
  get roleOptions(): Option<string>[] {
    return this.roles().map((r) => ({ pkid: r.roleId, label: appRoleLabel(r) }));
  }

  get activeFilterCount(): number {
    return Object.values(this.filters).filter((v) => v !== null && v !== undefined && v !== '')
      .length;
  }

  ngOnInit(): void {
    this.applyQueryParams();
    this.lookups.appRoles().subscribe({
      next: (roles) => this.roles.set(roles),
      error: () => this.roles.set([]),
    });
    this.search(false);
  }

  /** Runs the query; `resetPage` sends the user back to page 1 for new filters. */
  search(resetPage = true): void {
    this.filters.passwordUpdatedFrom = toIsoDate(this.dates.from);
    this.filters.passwordUpdatedTo = toIsoDate(this.dates.to);
    sessionStorage.setItem(FILTERS_KEY, JSON.stringify(this.filters));
    if (resetPage) {
      this.onPage({ first: 0, rows: this.page.rows });
    }
    this.loading.set(true);
    this.service.query(this.filters).subscribe({
      next: (users) => {
        this.users.set(users);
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
    this.dates = this.datesFromFilters();
    this.search();
  }

  onSort(event: SortEvent): void {
    this.sort = { field: event.field ?? 'pkid', order: event.order ?? -1 };
    sessionStorage.setItem(SORT_KEY, JSON.stringify(this.sort));
  }

  onPage(event: TablePageEvent): void {
    this.page = { first: event.first, rows: event.rows };
    sessionStorage.setItem(PAGE_KEY, JSON.stringify(this.page));
  }

  add(): void {
    this.router.navigate(['/app-users', 'new']);
  }

  confirmDelete(user: AppUser): void {
    this.confirm.confirm({
      header: '刪除使用者',
      message: `確定要刪除使用者「${user.userName}（${user.userId}）」嗎？${
        user.roleCount > 0 ? `<br>此使用者有 ${user.roleCount} 個角色，指派關係會一併移除。` : ''
      }`,
      icon: 'pi pi-exclamation-triangle',
      acceptButtonProps: { label: '刪除', severity: 'danger' },
      rejectButtonProps: { label: '取消', severity: 'secondary', outlined: true },
      accept: () => this.delete(user),
    });
  }

  private delete(user: AppUser): void {
    this.service.delete(user.userId).subscribe({
      next: () => {
        this.messages.add({ severity: 'success', summary: '已刪除', detail: user.userId });
        this.search(false);
      },
      error: (err) =>
        this.messages.add({ severity: 'error', summary: '刪除失敗', detail: httpErrorMessage(err) }),
    });
  }

  /** An incoming ?roleId= replaces the saved filters with just that filter. */
  private applyQueryParams(): void {
    const roleId = this.roleId();
    if (!roleId) return;
    this.filters = { ...emptyFilters(), roleId };
    this.dates = this.datesFromFilters();
    this.page = { ...this.page, first: 0 };
  }

  private datesFromFilters(): { from: Date | null; to: Date | null } {
    return {
      from: parseIsoDate(this.filters.passwordUpdatedFrom),
      to: parseIsoDate(this.filters.passwordUpdatedTo),
    };
  }
}
