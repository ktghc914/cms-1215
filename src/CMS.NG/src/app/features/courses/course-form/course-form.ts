import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DatePickerModule } from 'primeng/datepicker';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MultiSelectModule } from 'primeng/multiselect';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { Observable, forkJoin, of } from 'rxjs';

import { addYears, parseIsoDate, toIsoDate, today } from '../../../core/date.util';
import { httpErrorMessage } from '../../../core/http-error';
import { LookupService } from '../../../core/lookup.service';
import { RowAuditBadgeComponent } from '../../../core/row-audit/row-audit-badge';
import { Course, CourseRequest, LONG_TEXT_FIELDS, LongTextField } from '../course.model';
import { CourseService } from '../course.service';

/** Rejects values that are only whitespace (Validators.required accepts '  '). */
const notBlank = Validators.pattern(/\S/);

/** Group validator: ScheduleOff must not be before ScheduleOn. */
function scheduleOrder(group: AbstractControl): ValidationErrors | null {
  const on = group.get('scheduleOn')?.value as Date | null;
  const off = group.get('scheduleOff')?.value as Date | null;
  return on && off && off < on ? { scheduleOrder: true } : null;
}

interface Option {
  pkid: number;
  label: string;
}

/** Years added to ScheduleOn to default ScheduleOff. */
export const DEFAULT_SCHEDULE_YEARS = 10;

@Component({
  selector: 'app-course-form',
  imports: [
    RowAuditBadgeComponent,
    ReactiveFormsModule,
    ButtonModule,
    CheckboxModule,
    DatePickerModule,
    InputNumberModule,
    InputTextModule,
    MultiSelectModule,
    SelectModule,
    TextareaModule,
  ],
  templateUrl: './course-form.html',
  styleUrl: './course-form.scss',
})
export class CourseForm implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly service = inject(CourseService);
  private readonly lookups = inject(LookupService);
  private readonly router = inject(Router);
  private readonly messages = inject(MessageService);

  /** Route param `:id` (pkid); undefined on /courses/new. */
  readonly id = input<string>();

  readonly isEdit = computed(() => !!this.id());
  /** pkid for the 異動紀錄 badge; null on /new. */
  readonly auditPkid = computed(() => (this.isEdit() ? Number(this.id()) : null));
  readonly saving = signal(false);
  readonly longTextFields = LONG_TEXT_FIELDS;

  readonly partnerOptions = signal<Option[]>([]);
  readonly courseGroupOptions = signal<Option[]>([]);
  readonly publishStatusOptions = signal<Option[]>([]);
  readonly certificationOptions = signal<Option[]>([]);
  readonly jobCategoryOptions = signal<Option[]>([]);

  readonly form = this.fb.group(
    {
      title: this.fb.nonNullable.control('', [Validators.required, notBlank, Validators.maxLength(200)]),
      officialTitle: this.fb.nonNullable.control('', [Validators.maxLength(300)]),
      courseId: this.fb.nonNullable.control('', [Validators.required, notBlank, Validators.maxLength(50)]),
      prodCourseId: this.fb.nonNullable.control('', [
        Validators.required,
        notBlank,
        Validators.maxLength(50),
      ]),
      friendlyUrl: this.fb.nonNullable.control('', [
        Validators.required,
        notBlank,
        Validators.maxLength(100),
      ]),
      displayOrder: this.fb.control<number | null>(0, Validators.required),
      partnerPkid: this.fb.control<number | null>(null, Validators.required),
      courseGroupPkid: this.fb.control<number | null>(null),
      publishStatusPkid: this.fb.control<number | null>(null, Validators.required),
      scheduleOn: this.fb.control<Date | null>(null, Validators.required),
      scheduleOff: this.fb.control<Date | null>(null, Validators.required),
      hour: this.fb.control<number | null>(0, [Validators.required, Validators.min(0), Validators.max(32767)]),
      listPrice: this.fb.control<number | null>(0, [Validators.required, Validators.min(0)]),
      learningCredit: this.fb.control<number | null>(0, [Validators.required, Validators.min(0)]),
      canRepeat: this.fb.nonNullable.control(false),
      objective: this.fb.nonNullable.control('', Validators.maxLength(4000)),
      target: this.fb.nonNullable.control('', Validators.maxLength(500)),
      prerequisites: this.fb.nonNullable.control('', Validators.maxLength(4000)),
      material: this.fb.nonNullable.control('', Validators.maxLength(500)),
      outline: this.fb.nonNullable.control(''),
      towardCertOrExam: this.fb.nonNullable.control(''),
      note: this.fb.nonNullable.control('', Validators.maxLength(4000)),
      otherInfo: this.fb.nonNullable.control('', Validators.maxLength(4000)),
      certificationPkids: this.fb.nonNullable.control<number[]>([]),
      jobCategoryPkids: this.fb.nonNullable.control<number[]>([]),
    },
    { validators: scheduleOrder },
  );

  constructor() {
    // ScheduleOff follows ScheduleOn (+10 years) until the user picks ScheduleOff themselves.
    this.form.controls.scheduleOn.valueChanges.pipe(takeUntilDestroyed()).subscribe((on) => {
      const off = this.form.controls.scheduleOff;
      if (on instanceof Date && !off.dirty) {
        off.setValue(addYears(on, DEFAULT_SCHEDULE_YEARS), { emitEvent: false });
      }
    });
  }

  ngOnInit(): void {
    const id = this.id();
    if (!id) {
      this.form.controls.scheduleOn.setValue(today()); // also defaults ScheduleOff
    }

    forkJoin({
      partners: this.lookups.partners(),
      courseGroups: this.lookups.courseGroups(),
      publishStatuses: this.lookups.publishStatuses(),
      certifications: this.lookups.certifications(),
      jobCategories: this.lookups.jobCategories(),
      course: id ? this.service.getById(Number(id)) : of(null),
    }).subscribe({
      next: (r) => {
        this.partnerOptions.set(r.partners.map((x) => ({ pkid: x.pkid, label: x.name })));
        this.courseGroupOptions.set(r.courseGroups.map((x) => ({ pkid: x.pkid, label: x.description })));
        this.publishStatusOptions.set(
          r.publishStatuses.map((x) => ({ pkid: x.pkid, label: x.description })),
        );
        this.certificationOptions.set(r.certifications.map((x) => ({ pkid: x.pkid, label: x.title })));
        this.jobCategoryOptions.set(r.jobCategories.map((x) => ({ pkid: x.pkid, label: x.description })));
        if (r.course) this.patch(r.course);
      },
      error: (err) => {
        this.messages.add({ severity: 'error', summary: '讀取失敗', detail: httpErrorMessage(err) });
        if (id) this.router.navigate(['/courses']);
      },
    });
  }

  showError(name: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[name];
    return control.invalid && (control.touched || control.dirty);
  }

  get showScheduleOrderError(): boolean {
    const off = this.form.controls.scheduleOff;
    return this.form.hasError('scheduleOrder') && (off.touched || off.dirty || this.form.touched);
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const v = this.form.getRawValue();
    const text = (s: string) => (s.trim() ? s.trim() : null);
    const request: CourseRequest = {
      pkid: this.isEdit() ? Number(this.id()) : 0, // IDENTITY: ignored on create
      title: v.title.trim(),
      officialTitle: text(v.officialTitle),
      courseId: v.courseId.trim(),
      prodCourseId: v.prodCourseId.trim(),
      friendlyUrl: v.friendlyUrl.trim(),
      displayOrder: v.displayOrder ?? 0,
      partnerPkid: v.partnerPkid!,
      courseGroupPkid: v.courseGroupPkid ?? null,
      publishStatusPkid: v.publishStatusPkid!,
      scheduleOn: toIsoDate(v.scheduleOn)!,
      scheduleOff: toIsoDate(v.scheduleOff)!,
      hour: v.hour ?? 0,
      listPrice: v.listPrice ?? 0,
      learningCredit: v.learningCredit ?? 0,
      canRepeat: v.canRepeat,
      objective: text(v.objective),
      target: text(v.target),
      prerequisites: text(v.prerequisites),
      material: text(v.material),
      outline: text(v.outline),
      towardCertOrExam: text(v.towardCertOrExam),
      note: text(v.note),
      otherInfo: text(v.otherInfo),
      certificationPkids: v.certificationPkids,
      jobCategoryPkids: v.jobCategoryPkids,
    };

    this.saving.set(true);
    const call: Observable<Course | void> = this.isEdit()
      ? this.service.update(request)
      : this.service.create(request);
    call.subscribe({
      next: (created) => {
        this.saving.set(false);
        this.messages.add({ severity: 'success', summary: '已儲存', detail: request.title });
        this.router.navigate(['/courses', created ? created.pkid : request.pkid]);
      },
      error: (err) => {
        this.saving.set(false);
        this.messages.add({ severity: 'error', summary: '儲存失敗', detail: httpErrorMessage(err) });
      },
    });
  }

  cancel(): void {
    const id = this.id();
    this.router.navigate(id ? ['/courses', Number(id)] : ['/courses']);
  }

  private patch(c: Course): void {
    const longText = Object.fromEntries(
      LONG_TEXT_FIELDS.map((f) => [f.key, c[f.key] ?? '']),
    ) as Record<LongTextField, string>;
    // ScheduleOn first: its valueChanges default is then overwritten by the loaded ScheduleOff.
    this.form.patchValue({
      title: c.title,
      officialTitle: c.officialTitle ?? '',
      courseId: c.courseId,
      prodCourseId: c.prodCourseId,
      friendlyUrl: c.friendlyUrl ?? '',
      displayOrder: c.displayOrder,
      partnerPkid: c.partnerPkid,
      courseGroupPkid: c.courseGroupPkid,
      publishStatusPkid: c.publishStatusPkid,
      scheduleOn: parseIsoDate(c.scheduleOn),
      scheduleOff: parseIsoDate(c.scheduleOff),
      hour: c.hour,
      listPrice: c.listPrice,
      learningCredit: c.learningCredit,
      canRepeat: c.canRepeat,
      ...longText,
      certificationPkids: (c.certifications ?? []).map((x) => x.pkid),
      jobCategoryPkids: (c.jobCategories ?? []).map((x) => x.pkid),
    });
    // A loaded record keeps its own ScheduleOff when ScheduleOn is changed later.
    this.form.controls.scheduleOff.markAsDirty();
  }
}
