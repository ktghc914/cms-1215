import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { Observable } from 'rxjs';

import { httpErrorMessage } from '../../../core/http-error';
import { RowAuditBadgeComponent } from '../../../core/row-audit/row-audit-badge';
import { PublishStatus, PublishStatusRequest } from '../publish-status.model';
import { PublishStatusService } from '../publish-status.service';

@Component({
  selector: 'app-publish-status-form',
  imports: [
    RowAuditBadgeComponent,
    ReactiveFormsModule,
    ButtonModule,
    CheckboxModule,
    InputNumberModule,
    InputTextModule,
  ],
  templateUrl: './publish-status-form.html',
  styleUrl: './publish-status-form.scss',
})
export class PublishStatusForm implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly service = inject(PublishStatusService);
  private readonly router = inject(Router);
  private readonly messages = inject(MessageService);

  /** Route param `:id` (pkid); undefined on /publish-statuses/new. */
  readonly id = input<string>();

  readonly isEdit = computed(() => !!this.id());
  /** pkid for the 異動紀錄 badge; null on /new. */
  readonly auditPkid = computed(() => (this.isEdit() ? Number(this.id()) : null));
  readonly saving = signal(false);

  readonly form = this.fb.group({
    // pkid is user-entered (tinyint, not IDENTITY); 0 is rejected like the API does.
    pkid: this.fb.control<number | null>(null, [
      Validators.required,
      Validators.min(1),
      Validators.max(255),
    ]),
    description: this.fb.nonNullable.control('', [Validators.required, Validators.maxLength(50)]),
    isDraft: this.fb.nonNullable.control(false),
    isPublished: this.fb.nonNullable.control(false),
    isDiscontinued: this.fb.nonNullable.control(false),
  });

  ngOnInit(): void {
    const id = this.id();
    if (!id) return;

    this.form.controls.pkid.disable(); // PK is immutable
    this.service.getById(Number(id)).subscribe({
      next: (status) => this.patch(status),
      error: (err) => {
        this.messages.add({ severity: 'error', summary: '讀取失敗', detail: httpErrorMessage(err) });
        this.router.navigate(['/publish-statuses']);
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

    const value = this.form.getRawValue();
    const request: PublishStatusRequest = {
      pkid: value.pkid!,
      description: value.description.trim(),
      isDraft: value.isDraft,
      isPublished: value.isPublished,
      isDiscontinued: value.isDiscontinued,
    };

    this.saving.set(true);
    const call: Observable<unknown> = this.isEdit()
      ? this.service.update(request)
      : this.service.create(request);
    call.subscribe({
      next: () => {
        this.saving.set(false);
        this.messages.add({ severity: 'success', summary: '已儲存', detail: request.description });
        this.router.navigate(['/publish-statuses', request.pkid]);
      },
      error: (err) => {
        this.saving.set(false);
        this.messages.add({ severity: 'error', summary: '儲存失敗', detail: httpErrorMessage(err) });
      },
    });
  }

  cancel(): void {
    const id = this.id();
    this.router.navigate(id ? ['/publish-statuses', Number(id)] : ['/publish-statuses']);
  }

  private patch(status: PublishStatus): void {
    this.form.patchValue({
      pkid: status.pkid,
      description: status.description,
      isDraft: status.isDraft,
      isPublished: status.isPublished,
      isDiscontinued: status.isDiscontinued,
    });
  }
}
