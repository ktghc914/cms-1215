import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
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
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { Observable } from 'rxjs';

import { toastHttpError } from '../../../core/http-error';
import { MenuService } from '../../../core/menu/menu.service';
import { RowAuditBadgeComponent } from '../../../core/row-audit/row-audit-badge';
import { IconPicker } from '../../../shared/icon-picker/icon-picker';
import { MenuGroup, MenuGroupRequest } from '../menu-group.model';
import { MenuGroupService } from '../menu-group.service';

/** Required after trimming: the API rejects whitespace-only values too. */
function notBlank(control: AbstractControl<string>): ValidationErrors | null {
  return control.value?.trim() ? null : { required: true };
}

@Component({
  selector: 'app-menu-group-form',
  imports: [
    RowAuditBadgeComponent,
    ReactiveFormsModule,
    ButtonModule,
    CheckboxModule,
    InputNumberModule,
    InputTextModule,
    IconPicker,
  ],
  templateUrl: './menu-group-form.html',
  styleUrl: './menu-group-form.scss',
})
export class MenuGroupForm implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly service = inject(MenuGroupService);
  private readonly menu = inject(MenuService);
  private readonly router = inject(Router);
  private readonly messages = inject(MessageService);

  /** Route param `:id` (MenuGroupId); undefined on /menu-groups/new. */
  readonly id = input<string>();

  readonly isEdit = computed(() => !!this.id());
  readonly saving = signal(false);
  private pkid = 0;
  /** Identity pkid of the loaded record for the 異動紀錄 badge (the PK is a string); null on /new. */
  readonly auditPkid = signal<number | null>(null);

  readonly form = this.fb.nonNullable.group({
    menuGroupId: ['', [notBlank, Validators.maxLength(50)]],
    labelZh: ['', [notBlank, Validators.maxLength(100)]],
    labelEn: ['', [notBlank, Validators.maxLength(100)]],
    icon: this.fb.control<string | null>(null, Validators.maxLength(100)),
    sortOrder: [0, [Validators.required]],
    isActive: [true],
  });

  ngOnInit(): void {
    const id = this.id();
    if (!id) return;

    this.form.controls.menuGroupId.disable(); // PK is immutable
    this.service.getById(id).subscribe({
      next: (group) => this.patch(group),
      error: (err) => {
        toastHttpError(this.messages, '讀取失敗', err);
        this.router.navigate(['/menu-groups']);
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
    const request: MenuGroupRequest = {
      pkid: this.pkid,
      menuGroupId: value.menuGroupId.trim(),
      labelZh: value.labelZh.trim(),
      labelEn: value.labelEn.trim(),
      icon: value.icon?.trim() || null,
      sortOrder: value.sortOrder ?? 0,
      isActive: value.isActive,
    };

    this.saving.set(true);
    const call: Observable<unknown> = this.isEdit()
      ? this.service.update(request)
      : this.service.create(request);
    call.subscribe({
      next: () => {
        this.saving.set(false);
        this.messages.add({ severity: 'success', summary: '已儲存', detail: request.menuGroupId });
        this.menu.reload(); // the sidebar shows the new label / icon / order straight away
        this.router.navigate(['/menu-groups', request.menuGroupId]);
      },
      error: (err) => {
        this.saving.set(false);
        toastHttpError(this.messages, '儲存失敗', err);
      },
    });
  }

  cancel(): void {
    const id = this.id();
    this.router.navigate(id ? ['/menu-groups', id] : ['/menu-groups']);
  }

  private patch(group: MenuGroup): void {
    this.pkid = group.pkid;
    this.auditPkid.set(group.pkid);
    this.form.patchValue({
      menuGroupId: group.menuGroupId,
      labelZh: group.labelZh,
      labelEn: group.labelEn,
      icon: group.icon,
      sortOrder: group.sortOrder,
      isActive: group.isActive,
    });
  }
}
