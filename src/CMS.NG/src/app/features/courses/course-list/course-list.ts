import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
import {
  Component,
  DestroyRef,
  Injector,
  OnInit,
  afterNextRender,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ConfirmationService, MessageService, SortEvent } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DatePickerModule } from 'primeng/datepicker';
import { DrawerModule } from 'primeng/drawer';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TableModule, TablePageEvent } from 'primeng/table';
import { TooltipModule } from 'primeng/tooltip';
import { EMPTY, Observable, Subject, catchError, concatMap, forkJoin, of, switchMap, tap } from 'rxjs';

import { parseIsoDate, toIsoDate } from '../../../core/date.util';
import { httpErrorMessage } from '../../../core/http-error';
import { LookupService } from '../../../core/lookup.service';
import { Course, CourseQuery } from '../course.model';
import { CourseService } from '../course.service';
import {
  EDITABLE_FIELDS,
  EditableField,
  EditorKind,
  draftFor,
  normalize,
  toCourseRequest,
  validateCell,
} from './inline-edit';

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

/** The cell currently in edit mode. */
interface EditingCell {
  pkid: number;
  field: EditableField;
}

/** A validated cell change waiting to be persisted; `previous` restores the row on failure. */
interface PendingSave {
  pkid: number;
  field: EditableField;
  value: unknown;
  previous: Partial<Course>;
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
    NgTemplateOutlet,
    FormsModule,
    RouterLink,
    ButtonModule,
    CheckboxModule,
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
  private readonly injector = inject(Injector);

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

  // ── In-place editing ─────────────────────────────────────────────
  /** Cell in edit mode (entered by double-click; single click does nothing). */
  readonly editing = signal<EditingCell | null>(null);
  /** Inline validation message for the editing cell. */
  readonly editError = signal<string | null>(null);
  /** Editor model (string / number / Date / boolean by column). */
  draft: unknown = null;
  /** True while a date-picker / select overlay is open: focus moving into it is not a blur. */
  private overlayOpen = false;
  private editCell: HTMLElement | null = null;
  /**
   * Saves run one at a time: each does GET-by-id (the list row lacks long text and n-n lists,
   * and PUT replaces the whole record) then PUT, so two quick edits can't overwrite each other.
   */
  private readonly saves = new Subject<PendingSave>();

  constructor() {
    this.saves
      .pipe(
        concatMap((s) => this.persist(s)),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe();
  }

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

  isEditing(c: Course, field: EditableField): boolean {
    const e = this.editing();
    return !!e && e.pkid === c.pkid && e.field === field;
  }

  kindOf(field: EditableField): EditorKind {
    return EDITABLE_FIELDS[field].kind;
  }

  labelOf(field: EditableField): string {
    return EDITABLE_FIELDS[field].label;
  }

  stepOf(field: EditableField): number {
    const d = EDITABLE_FIELDS[field];
    return 'step' in d ? d.step : 1;
  }

  /** Double-click handler on an editable cell. */
  startEdit(c: Course, field: EditableField, event: Event): void {
    if (this.isEditing(c, field)) return;
    // A cell left invalid stays in edit mode until the user starts another edit; its draft is discarded.
    this.editing.set({ pkid: c.pkid, field });
    this.editError.set(null);
    this.draft = draftFor(c, field);
    this.overlayOpen = false;
    this.editCell = event.currentTarget as HTMLElement;
    const cell = this.editCell;
    afterNextRender(
      () => cell.querySelector<HTMLElement>('input:not([type=hidden]), [tabindex="0"]')?.focus(),
      { injector: this.injector },
    );
  }

  onDraftChange(value: unknown): void {
    this.draft = value;
    this.editError.set(null);
  }

  /** Focus left the editing cell → persist, unless focus moved within it or into its overlay. */
  onCellFocusOut(event: FocusEvent): void {
    if (!this.editing()) return;
    const next = event.relatedTarget as Node | null;
    if (next && (event.currentTarget as HTMLElement).contains(next)) return;
    if (this.overlayOpen) return;
    this.commit();
  }

  onOverlayShow(): void {
    this.overlayOpen = true;
  }

  /** Overlay closed (date picked, option chosen or clicked away): commit if focus isn't back in the cell. */
  onOverlayHide(): void {
    this.overlayOpen = false;
    setTimeout(() => {
      if (this.editing() && !this.editCell?.contains(document.activeElement)) this.commit();
    });
  }

  cancelEdit(): void {
    this.editing.set(null);
    this.editError.set(null);
    this.overlayOpen = false;
    this.editCell = null;
  }

  /** Validates the draft; on success leaves edit mode, updates the row and queues the save. */
  commit(): void {
    const e = this.editing();
    if (!e) return;
    const row = this.courses().find((c) => c.pkid === e.pkid);
    if (!row) {
      this.cancelEdit();
      return;
    }

    const error = validateCell(e.field, this.draft, row);
    if (error) {
      this.editError.set(error); // stay in edit mode
      return;
    }

    const value = normalize(e.field, this.draft);
    this.cancelEdit();
    if (value === row[e.field]) return;

    const previous: Partial<Course> = { [e.field]: row[e.field] };
    if (e.field === 'publishStatusPkid') previous.publishStatus = row.publishStatus;
    this.patchRow(row.pkid, this.patchFor(e.field, value));
    this.saves.next({ pkid: row.pkid, field: e.field, value, previous });
  }

  private persist(s: PendingSave): Observable<unknown> {
    return this.service.getById(s.pkid).pipe(
      switchMap((detail) => this.service.update({ ...toCourseRequest(detail), [s.field]: s.value })),
      tap(() =>
        this.messages.add({
          severity: 'success',
          summary: '已儲存',
          detail: `${s.pkid} ${EDITABLE_FIELDS[s.field].label}`,
        }),
      ),
      catchError((err) => {
        this.patchRow(s.pkid, s.previous);
        this.messages.add({ severity: 'error', summary: '儲存失敗', detail: httpErrorMessage(err) });
        return EMPTY;
      }),
    );
  }

  private patchFor(field: EditableField, value: unknown): Partial<Course> {
    const patch: Partial<Course> = { [field]: value };
    if (field === 'publishStatusPkid') {
      const option = this.publishStatusOptions().find((o) => o.pkid === value);
      patch.publishStatus = option ? { pkid: option.pkid, description: option.label } : null;
    }
    return patch;
  }

  private patchRow(pkid: number, patch: Partial<Course>): void {
    this.courses.update((list) => list.map((c) => (c.pkid === pkid ? { ...c, ...patch } : c)));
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
