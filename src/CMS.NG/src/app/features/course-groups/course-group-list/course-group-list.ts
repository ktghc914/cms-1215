import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ConfirmationService, MessageService, SortEvent } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DrawerModule } from 'primeng/drawer';
import { InputTextModule } from 'primeng/inputtext';
import { TableModule, TablePageEvent } from 'primeng/table';
import { TooltipModule } from 'primeng/tooltip';

import { httpErrorMessage } from '../../../core/http-error';
import { CourseGroup, CourseGroupQuery } from '../course-group.model';
import { CourseGroupService } from '../course-group.service';

export const FILTERS_KEY = 'course-group-list-filters';
export const SORT_KEY = 'course-group-list-sort';
export const PAGE_KEY = 'course-group-list-page';

interface SortState {
  field: string;
  order: number;
}

interface PageState {
  first: number;
  rows: number;
}

const emptyFilters = (): CourseGroupQuery => ({ keyword: null });

function load<T>(key: string, fallback: T): T {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? { ...fallback, ...(JSON.parse(raw) as T) } : fallback;
  } catch {
    return fallback;
  }
}

@Component({
  selector: 'app-course-group-list',
  imports: [FormsModule, RouterLink, ButtonModule, DrawerModule, InputTextModule, TableModule, TooltipModule],
  templateUrl: './course-group-list.html',
  styleUrl: './course-group-list.scss',
})
export class CourseGroupList implements OnInit {
  private readonly service = inject(CourseGroupService);
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmationService);
  private readonly messages = inject(MessageService);

  readonly courseGroups = signal<CourseGroup[]>([]);
  readonly loading = signal(false);

  drawerVisible = false;
  filters: CourseGroupQuery = load(FILTERS_KEY, emptyFilters());
  sort: SortState = load(SORT_KEY, { field: 'pkid', order: -1 });
  page: PageState = load(PAGE_KEY, { first: 0, rows: 20 });

  readonly rowsPerPageOptions = [10, 20, 50, 100];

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
        this.courseGroups.set(rows);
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
    this.sort = { field: event.field ?? 'pkid', order: event.order ?? -1 };
    sessionStorage.setItem(SORT_KEY, JSON.stringify(this.sort));
  }

  onPage(event: TablePageEvent): void {
    this.page = { first: event.first, rows: event.rows };
    sessionStorage.setItem(PAGE_KEY, JSON.stringify(this.page));
  }

  add(): void {
    this.router.navigate(['/course-groups', 'new']);
  }

  confirmDelete(group: CourseGroup): void {
    this.confirm.confirm({
      header: '刪除課程群組',
      message: `確定要刪除主代碼 <b>${group.pkid}</b>「${group.description}」？${
        group.inUseCount > 0
          ? `<br>此群組仍有課程 ${group.courseCount} 筆、` +
            `廠商課程群組 ${group.partnerCourseGroupCount} 筆使用中，將無法刪除。`
          : ''
      }`,
      icon: 'pi pi-exclamation-triangle',
      acceptButtonProps: { label: '刪除', severity: 'danger' },
      rejectButtonProps: { label: '取消', severity: 'secondary', outlined: true },
      accept: () => this.delete(group),
    });
  }

  private delete(group: CourseGroup): void {
    this.service.delete(group.pkid).subscribe({
      next: () => {
        this.messages.add({ severity: 'success', summary: '已刪除', detail: group.description });
        this.search(false);
      },
      error: (err) =>
        this.messages.add({ severity: 'error', summary: '刪除失敗', detail: httpErrorMessage(err) }),
    });
  }
}
