import { DecimalPipe } from '@angular/common';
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
import { TooltipModule } from 'primeng/tooltip';
import { Observable, catchError, forkJoin, of } from 'rxjs';

import { parseIsoDate, toIsoDate } from '../../../core/date.util';
import { httpErrorMessage } from '../../../core/http-error';
import { LookupService } from '../../../core/lookup.service';
import { Course, CourseQuery } from '../course.model';
import { CourseService } from '../course.service';

export const FILTERS_KEY = 'course-list-filters';
export const SORT_KEY = 'course-list-sort';
export const PAGE_KEY = 'course-list-page';

interface SortState {
  field: string;
  order: number;
}

interface PageState {
  first: number;
  rows: number;
}

interface Option<T = number> {
  pkid: T;
  label: string;
}

/** The four date-range filter fields (stored in the filter as 'yyyy-MM-dd'). */
const DATE_KEYS = ['scheduleOnFrom', 'scheduleOnTo', 'scheduleOffFrom', 'scheduleOffTo'] as const;
type DateKey = (typeof DATE_KEYS)[number];

const emptyFilters = (): CourseQuery => ({
  keyword: null,
  partnerPkid: null,
  courseGroupPkid: null,
  publishStatusPkid: null,
  certificationPkid: null,
  jobCategoryPkid: null,
  canRepeat: null,
  scheduleOnFrom: null,
  scheduleOnTo: null,
  scheduleOffFrom: null,
  scheduleOffTo: null,
});

function load<T>(key: string, fallback: T): T {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? { ...fallback, ...(JSON.parse(raw) as T) } : fallback;
  } catch {
    return fallback;
  }
}

/** A failed lookup only empties its dropdown; the list itself still loads. */
const orEmpty = <T>(source: Observable<T[]>): Observable<T[]> => source.pipe(catchError(() => of([])));

@Component({
  selector: 'app-course-list',
  imports: [
    DecimalPipe,
    FormsModule,
    RouterLink,
    ButtonModule,
    DatePickerModule,
    DrawerModule,
    InputTextModule,
    SelectModule,
    TableModule,
    TooltipModule,
  ],
  templateUrl: './course-list.html',
  styleUrl: './course-list.scss',
})
export class CourseList implements OnInit {
  private readonly service = inject(CourseService);
  private readonly lookups = inject(LookupService);
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmationService);
  private readonly messages = inject(MessageService);

  /** Query params from Partner / CourseGroup / PublishStatus 查看課程 links; they replace saved filters. */
  readonly partnerPkid = input<string>();
  readonly courseGroupPkid = input<string>();
  readonly publishStatusPkid = input<string>();

  readonly courses = signal<Course[]>([]);
  readonly loading = signal(false);

  readonly partnerOptions = signal<Option[]>([]);
  readonly courseGroupOptions = signal<Option[]>([]);
  readonly publishStatusOptions = signal<Option[]>([]);
  readonly certificationOptions = signal<Option[]>([]);
  readonly jobCategoryOptions = signal<Option[]>([]);
  readonly canRepeatOptions: Option<boolean>[] = [
    { pkid: true, label: '是' },
    { pkid: false, label: '否' },
  ];

  drawerVisible = false;
  filters: CourseQuery = load(FILTERS_KEY, emptyFilters());
  /** p-datepicker models for the date-range filters; converted to strings in search(). */
  dates: Record<DateKey, Date | null> = this.datesFromFilters();
  sort: SortState = load(SORT_KEY, { field: 'displayOrder', order: 1 });
  page: PageState = load(PAGE_KEY, { first: 0, rows: 20 });

  readonly rowsPerPageOptions = [10, 20, 50, 100];

  get activeFilterCount(): number {
    return Object.values(this.filters).filter((v) => v !== null && v !== undefined && v !== '')
      .length;
  }

  ngOnInit(): void {
    this.applyQueryParams();
    forkJoin({
      partners: orEmpty(this.lookups.partners()),
      courseGroups: orEmpty(this.lookups.courseGroups()),
      publishStatuses: orEmpty(this.lookups.publishStatuses()),
      certifications: orEmpty(this.lookups.certifications()),
      jobCategories: orEmpty(this.lookups.jobCategories()),
    }).subscribe((l) => {
      this.partnerOptions.set(l.partners.map((x) => ({ pkid: x.pkid, label: x.name })));
      this.courseGroupOptions.set(l.courseGroups.map((x) => ({ pkid: x.pkid, label: x.description })));
      this.publishStatusOptions.set(
        l.publishStatuses.map((x) => ({ pkid: x.pkid, label: x.description })),
      );
      this.certificationOptions.set(l.certifications.map((x) => ({ pkid: x.pkid, label: x.title })));
      this.jobCategoryOptions.set(l.jobCategories.map((x) => ({ pkid: x.pkid, label: x.description })));
    });
    this.search(false);
  }

  /** Runs the query; `resetPage` sends the user back to page 1 for new filters. */
  search(resetPage = true): void {
    for (const key of DATE_KEYS) this.filters[key] = toIsoDate(this.dates[key]);
    sessionStorage.setItem(FILTERS_KEY, JSON.stringify(this.filters));
    if (resetPage) {
      this.onPage({ first: 0, rows: this.page.rows });
    }
    this.loading.set(true);
    this.service.query(this.filters).subscribe({
      next: (rows) => {
        this.courses.set(rows);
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
    this.sort = { field: event.field ?? 'displayOrder', order: event.order ?? 1 };
    sessionStorage.setItem(SORT_KEY, JSON.stringify(this.sort));
  }

  onPage(event: TablePageEvent): void {
    this.page = { first: event.first, rows: event.rows };
    sessionStorage.setItem(PAGE_KEY, JSON.stringify(this.page));
  }

  add(): void {
    this.router.navigate(['/courses', 'new']);
  }

  confirmDelete(course: Course): void {
    this.confirm.confirm({
      header: '刪除課程',
      message: `確定要刪除主代碼 <b>${course.pkid}</b>「${course.title}」？${
        course.inUseCount > 0
          ? `<br>此課程仍有課程問答 ${course.faqCount} 筆、相關連結 ${course.relatedLinkCount} 筆、` +
            `熱門課程 ${course.hotCourseCount} 筆使用中，將無法刪除。`
          : '<br>對應認證與職務類別的關聯會一併移除。'
      }`,
      icon: 'pi pi-exclamation-triangle',
      acceptButtonProps: { label: '刪除', severity: 'danger' },
      rejectButtonProps: { label: '取消', severity: 'secondary', outlined: true },
      accept: () => this.delete(course),
    });
  }

  private delete(course: Course): void {
    this.service.delete(course.pkid).subscribe({
      next: () => {
        this.messages.add({ severity: 'success', summary: '已刪除', detail: course.title });
        this.search(false);
      },
      error: (err) =>
        this.messages.add({ severity: 'error', summary: '刪除失敗', detail: httpErrorMessage(err) }),
    });
  }

  /** An incoming FK query param replaces the saved filters with just that filter. */
  private applyQueryParams(): void {
    const params: Partial<Record<'partnerPkid' | 'courseGroupPkid' | 'publishStatusPkid', string>> = {
      partnerPkid: this.partnerPkid(),
      courseGroupPkid: this.courseGroupPkid(),
      publishStatusPkid: this.publishStatusPkid(),
    };
    const given = Object.entries(params).filter(([, v]) => v && !isNaN(Number(v)));
    if (!given.length) return;

    this.filters = emptyFilters();
    for (const [key, value] of given) {
      (this.filters as Record<string, unknown>)[key] = Number(value);
    }
    this.dates = this.datesFromFilters();
    this.page = { ...this.page, first: 0 };
  }

  private datesFromFilters(): Record<DateKey, Date | null> {
    return {
      scheduleOnFrom: parseIsoDate(this.filters.scheduleOnFrom),
      scheduleOnTo: parseIsoDate(this.filters.scheduleOnTo),
      scheduleOffFrom: parseIsoDate(this.filters.scheduleOffFrom),
      scheduleOffTo: parseIsoDate(this.filters.scheduleOffTo),
    };
  }
}
