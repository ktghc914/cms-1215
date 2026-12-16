import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { Observable } from 'rxjs';

import { httpErrorMessage } from '../../../core/http-error';
import { RowAuditBadgeComponent } from '../../../core/row-audit/row-audit-badge';
import { CourseGroup, CourseGroupRequest } from '../course-group.model';
import { CourseGroupService } from '../course-group.service';

/** Rejects values that are only whitespace (Validators.required accepts '  '). */
const notBlank = Validators.pattern(/\S/);

@Component({
  selector: 'app-course-group-form',
  imports: [RowAuditBadgeComponent, ReactiveFormsModule, ButtonModule, InputTextModule],
  templateUrl: './course-group-form.html',
  styleUrl: './course-group-form.scss',
})
export class CourseGroupForm implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly service = inject(CourseGroupService);
  private readonly router = inject(Router);
  private readonly messages = inject(MessageService);

  /** Route param `:id` (pkid); undefined on /course-groups/new. */
  readonly id = input<string>();

  readonly isEdit = computed(() => !!this.id());
  /** pkid for the 異動紀錄 badge; null on /new. */
  readonly auditPkid = computed(() => (this.isEdit() ? Number(this.id()) : null));
  readonly saving = signal(false);

  readonly form = this.fb.group({
    description: this.fb.nonNullable.control('', [
      Validators.required,
      notBlank,
      Validators.maxLength(100),
    ]),
  });

  ngOnInit(): void {
    const id = this.id();
    if (!id) return;

    this.service.getById(Number(id)).subscribe({
      next: (group) => this.form.patchValue({ description: group.description }),
      error: (err) => {
        this.messages.add({ severity: 'error', summary: '讀取失敗', detail: httpErrorMessage(err) });
        this.router.navigate(['/course-groups']);
      },
    });
  }

  showError(name: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[name];
    return control.invalid && (control.touched || control.dirty);
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const request: CourseGroupRequest = {
      pkid: this.isEdit() ? Number(this.id()) : 0, // IDENTITY: ignored on create
      description: this.form.getRawValue().description.trim(),
    };

    this.saving.set(true);
    const call: Observable<CourseGroup | void> = this.isEdit()
      ? this.service.update(request)
      : this.service.create(request);
    call.subscribe({
      next: (created) => {
        this.saving.set(false);
        this.messages.add({ severity: 'success', summary: '已儲存', detail: request.description });
        this.router.navigate(['/course-groups', created ? created.pkid : request.pkid]);
      },
      error: (err) => {
        this.saving.set(false);
        this.messages.add({ severity: 'error', summary: '儲存失敗', detail: httpErrorMessage(err) });
      },
    });
  }

  cancel(): void {
    const id = this.id();
    this.router.navigate(id ? ['/course-groups', Number(id)] : ['/course-groups']);
  }
}
