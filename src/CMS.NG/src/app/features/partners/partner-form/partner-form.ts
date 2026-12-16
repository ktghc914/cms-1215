import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { Observable } from 'rxjs';

import { httpErrorMessage } from '../../../core/http-error';
import { RowAuditBadgeComponent } from '../../../core/row-audit/row-audit-badge';
import { Partner, PartnerRequest } from '../partner.model';
import { PartnerService } from '../partner.service';

/** Rejects values that are only whitespace (Validators.required accepts '  '). */
const notBlank = Validators.pattern(/\S/);

@Component({
  selector: 'app-partner-form',
  imports: [
    RowAuditBadgeComponent,
    ReactiveFormsModule,
    ButtonModule,
    InputNumberModule,
    InputTextModule,
  ],
  templateUrl: './partner-form.html',
  styleUrl: './partner-form.scss',
})
export class PartnerForm implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly service = inject(PartnerService);
  private readonly router = inject(Router);
  private readonly messages = inject(MessageService);

  /** Route param `:id` (pkid); undefined on /partners/new. */
  readonly id = input<string>();

  readonly isEdit = computed(() => !!this.id());
  /** pkid for the 異動紀錄 badge; null on /new. */
  readonly auditPkid = computed(() => (this.isEdit() ? Number(this.id()) : null));
  readonly saving = signal(false);

  readonly form = this.fb.group({
    name: this.fb.nonNullable.control('', [Validators.required, notBlank, Validators.maxLength(50)]),
    appKey: this.fb.nonNullable.control('', [Validators.required, notBlank, Validators.maxLength(10)]),
    nameOnPartnerMenu: this.fb.nonNullable.control('', [
      Validators.required,
      notBlank,
      Validators.maxLength(200),
    ]),
    nameOnCourseDetailPage: this.fb.nonNullable.control('', [
      Validators.required,
      notBlank,
      Validators.maxLength(50),
    ]),
    displayOrder: this.fb.control<number | null>(0, [Validators.required, Validators.min(0)]),
    imageFilename: this.fb.nonNullable.control('', [Validators.maxLength(50)]),
  });

  ngOnInit(): void {
    const id = this.id();
    if (!id) return;

    this.service.getById(Number(id)).subscribe({
      next: (partner) => this.patch(partner),
      error: (err) => {
        this.messages.add({ severity: 'error', summary: '讀取失敗', detail: httpErrorMessage(err) });
        this.router.navigate(['/partners']);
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
    const imageFilename = value.imageFilename.trim();
    const request: PartnerRequest = {
      pkid: this.isEdit() ? Number(this.id()) : 0, // IDENTITY: ignored on create
      name: value.name.trim(),
      appKey: value.appKey.trim(),
      nameOnPartnerMenu: value.nameOnPartnerMenu.trim(),
      nameOnCourseDetailPage: value.nameOnCourseDetailPage.trim(),
      displayOrder: value.displayOrder!,
      imageFilename: imageFilename || null,
    };

    this.saving.set(true);
    const call: Observable<Partner | void> = this.isEdit()
      ? this.service.update(request)
      : this.service.create(request);
    call.subscribe({
      next: (created) => {
        this.saving.set(false);
        this.messages.add({ severity: 'success', summary: '已儲存', detail: request.name });
        this.router.navigate(['/partners', created ? created.pkid : request.pkid]);
      },
      error: (err) => {
        this.saving.set(false);
        this.messages.add({ severity: 'error', summary: '儲存失敗', detail: httpErrorMessage(err) });
      },
    });
  }

  cancel(): void {
    const id = this.id();
    this.router.navigate(id ? ['/partners', Number(id)] : ['/partners']);
  }

  private patch(partner: Partner): void {
    this.form.patchValue({
      name: partner.name,
      appKey: partner.appKey,
      nameOnPartnerMenu: partner.nameOnPartnerMenu,
      nameOnCourseDetailPage: partner.nameOnCourseDetailPage,
      displayOrder: partner.displayOrder,
      imageFilename: partner.imageFilename ?? '',
    });
  }
}
