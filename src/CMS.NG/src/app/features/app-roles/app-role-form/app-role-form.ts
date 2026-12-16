import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MultiSelectModule } from 'primeng/multiselect';
import { Observable, forkJoin, of } from 'rxjs';

import { httpErrorMessage } from '../../../core/http-error';
import { LookupService, appUserLabel } from '../../../core/lookup.service';
import { RowAuditBadgeComponent } from '../../../core/row-audit/row-audit-badge';
import { AppRole, AppRoleRequest, AppUserLookup } from '../app-role.model';
import { AppRoleService } from '../app-role.service';

@Component({
  selector: 'app-app-role-form',
  imports: [
    RowAuditBadgeComponent,
    ReactiveFormsModule,
    ButtonModule,
    InputNumberModule,
    InputTextModule,
    MultiSelectModule,
  ],
  templateUrl: './app-role-form.html',
  styleUrl: './app-role-form.scss',
})
export class AppRoleForm implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly service = inject(AppRoleService);
  private readonly lookups = inject(LookupService);
  private readonly router = inject(Router);
  private readonly messages = inject(MessageService);

  /** Route param `:id` (RoleId); undefined on /app-roles/new. */
  readonly id = input<string>();

  readonly isEdit = computed(() => !!this.id());
  readonly users = signal<AppUserLookup[]>([]);
  readonly saving = signal(false);
  private pkid = 0;
  /** Identity pkid of the loaded record for the 異動紀錄 badge (the PK is a string); null on /new. */
  readonly auditPkid = signal<number | null>(null);

  readonly form = this.fb.nonNullable.group({
    roleId: ['', [Validators.required, Validators.maxLength(200)]],
    roleName: ['', [Validators.required, Validators.maxLength(200)]],
    permissionLevel: [100, [Validators.required, Validators.min(0)]],
    description: ['', [Validators.maxLength(400)]],
    userIds: [[] as string[]],
  });

  /** Mapped `{ pkid, label }[]` options for the users multiselect. */
  get userOptions(): { pkid: string; label: string }[] {
    return this.users().map((u) => ({ pkid: u.userId, label: appUserLabel(u) }));
  }

  ngOnInit(): void {
    const id = this.id();
    if (id) {
      this.form.controls.roleId.disable(); // PK is immutable
    }

    forkJoin({
      users: this.lookups.appUsers(),
      role: id ? this.service.getById(id) : of(null),
    }).subscribe({
      next: ({ users, role }) => {
        this.users.set(users);
        if (role) this.patch(role);
      },
      error: (err) => {
        this.messages.add({ severity: 'error', summary: '讀取失敗', detail: httpErrorMessage(err) });
        if (id) this.router.navigate(['/app-roles']);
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
    const request: AppRoleRequest = {
      pkid: this.pkid,
      roleId: value.roleId.trim(),
      roleName: value.roleName.trim(),
      permissionLevel: value.permissionLevel,
      description: value.description.trim() || null,
      userIds: value.userIds,
    };

    this.saving.set(true);
    const call: Observable<unknown> = this.isEdit()
      ? this.service.update(request)
      : this.service.create(request);
    call.subscribe({
      next: () => {
        this.saving.set(false);
        this.messages.add({ severity: 'success', summary: '已儲存', detail: request.roleId });
        this.router.navigate(['/app-roles', request.roleId]);
      },
      error: (err) => {
        this.saving.set(false);
        this.messages.add({ severity: 'error', summary: '儲存失敗', detail: httpErrorMessage(err) });
      },
    });
  }

  cancel(): void {
    const id = this.id();
    this.router.navigate(id ? ['/app-roles', id] : ['/app-roles']);
  }

  private patch(role: AppRole): void {
    this.pkid = role.pkid;
    this.auditPkid.set(role.pkid);
    this.form.patchValue({
      roleId: role.roleId,
      roleName: role.roleName,
      permissionLevel: role.permissionLevel,
      description: role.description ?? '',
      userIds: role.users.map((u) => u.userId),
    });
  }
}
