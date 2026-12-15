import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { InputTextModule } from 'primeng/inputtext';
import { MultiSelectModule } from 'primeng/multiselect';
import { Observable, forkJoin, of } from 'rxjs';

import { httpErrorMessage } from '../../../core/http-error';
import { LookupService, appRoleLabel } from '../../../core/lookup.service';
import { AppRoleLookup, AppUser, AppUserRequest } from '../app-user.model';
import { AppUserService } from '../app-user.service';

/** Same rule as .NET's [EmailAddress]-friendly shape: something@something.something, no spaces. */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

@Component({
  selector: 'app-app-user-form',
  imports: [ReactiveFormsModule, ButtonModule, CheckboxModule, InputTextModule, MultiSelectModule],
  templateUrl: './app-user-form.html',
  styleUrl: './app-user-form.scss',
})
export class AppUserForm implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly service = inject(AppUserService);
  private readonly lookups = inject(LookupService);
  private readonly router = inject(Router);
  private readonly messages = inject(MessageService);

  /** Route param `:id` (UserId); undefined on /app-users/new. */
  readonly id = input<string>();

  readonly isEdit = computed(() => !!this.id());
  readonly roles = signal<AppRoleLookup[]>([]);
  readonly saving = signal(false);
  private pkid = 0;

  // No password control: the server assigns the default password on create.
  readonly form = this.fb.nonNullable.group({
    userId: ['', [Validators.required, Validators.maxLength(200), Validators.pattern(EMAIL_PATTERN)]],
    userName: ['', [Validators.required, Validators.maxLength(200)]],
    isActive: [true],
    roleIds: [[] as string[]],
  });

  /** Mapped `{ pkid, label }[]` options for the roles multiselect. */
  get roleOptions(): { pkid: string; label: string }[] {
    return this.roles().map((r) => ({ pkid: r.roleId, label: appRoleLabel(r) }));
  }

  ngOnInit(): void {
    const id = this.id();
    if (id) {
      this.form.controls.userId.disable(); // PK is immutable
    }

    forkJoin({
      roles: this.lookups.appRoles(),
      user: id ? this.service.getById(id) : of(null),
    }).subscribe({
      next: ({ roles, user }) => {
        this.roles.set(roles);
        if (user) this.patch(user);
      },
      error: (err) => {
        this.messages.add({ severity: 'error', summary: '讀取失敗', detail: httpErrorMessage(err) });
        if (id) this.router.navigate(['/app-users']);
      },
    });
  }

  showError(name: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[name];
    return control.invalid && (control.touched || control.dirty);
  }

  save(): void {
    // Trim first so " a@b.com " passes the e-mail pattern and "   " fails required.
    const { userId, userName } = this.form.getRawValue();
    this.form.patchValue({ userId: userId.trim(), userName: userName.trim() });
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const value = this.form.getRawValue();
    const request: AppUserRequest = {
      pkid: this.pkid,
      userId: value.userId,
      userName: value.userName,
      isActive: value.isActive,
      roleIds: value.roleIds,
    };

    this.saving.set(true);
    const call: Observable<unknown> = this.isEdit()
      ? this.service.update(request)
      : this.service.create(request);
    call.subscribe({
      next: () => {
        this.saving.set(false);
        this.messages.add({ severity: 'success', summary: '已儲存', detail: request.userId });
        this.router.navigate(['/app-users', request.userId]);
      },
      error: (err) => {
        this.saving.set(false);
        this.messages.add({ severity: 'error', summary: '儲存失敗', detail: httpErrorMessage(err) });
      },
    });
  }

  cancel(): void {
    const id = this.id();
    this.router.navigate(id ? ['/app-users', id] : ['/app-users']);
  }

  private patch(user: AppUser): void {
    this.pkid = user.pkid;
    this.form.patchValue({
      userId: user.userId,
      userName: user.userName,
      isActive: user.isActive,
      roleIds: user.roles.map((r) => r.roleId),
    });
  }
}
