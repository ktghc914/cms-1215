import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MultiSelectModule } from 'primeng/multiselect';
import { Observable, forkJoin, of } from 'rxjs';

import { AuthService } from '../../../core/auth/auth.service';
import { toastHttpError } from '../../../core/http-error';
import { LookupService, appRoleLabel } from '../../../core/lookup.service';
import { RowAuditBadgeComponent } from '../../../core/row-audit/row-audit-badge';
import { AppRoleLookup, AppUser, AppUserRequest } from '../app-user.model';
import { AppUserService } from '../app-user.service';

/** Same rule as .NET's [EmailAddress]-friendly shape: something@something.something, no spaces. */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@][^\s@.]*\.[^\s@]+$/;

@Component({
  selector: 'app-app-user-form',
  imports: [
    RowAuditBadgeComponent,
    ReactiveFormsModule,
    ButtonModule,
    CheckboxModule,
    DialogModule,
    InputTextModule,
    MultiSelectModule,
  ],
  templateUrl: './app-user-form.html',
  styleUrl: './app-user-form.scss',
})
export class AppUserForm implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly service = inject(AppUserService);
  private readonly lookups = inject(LookupService);
  private readonly router = inject(Router);
  private readonly messages = inject(MessageService);
  private readonly confirm = inject(ConfirmationService);
  private readonly auth = inject(AuthService);

  /** Route param `:id` (UserId); undefined on /app-users/new. */
  readonly id = input<string>();

  readonly isEdit = computed(() => !!this.id());
  readonly roles = signal<AppRoleLookup[]>([]);
  readonly saving = signal(false);
  readonly resetting = signal(false);
  /** The one-time password shown once after create / reset; null when the dialog is closed. */
  readonly initialPassword = signal<string | null>(null);
  private afterPasswordDialog: (() => void) | null = null;
  /** Hides the reset-password button for non-Admins; the API returns 403 to them regardless. */
  readonly isAdmin = this.auth.isAdmin;
  private pkid = 0;
  /** Identity pkid of the loaded record for the 異動紀錄 badge (the PK is a string); null on /new. */
  readonly auditPkid = signal<number | null>(null);

  // No password control: the server creates a one-time password on create.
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
        toastHttpError(this.messages, '讀取失敗', err);
        if (id) void this.router.navigate(['/app-users']);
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
    const call: Observable<{ initialPassword?: string } | void> = this.isEdit()
      ? this.service.update(request)
      : this.service.create(request);
    call.subscribe({
      next: (result) => {
        this.saving.set(false);
        this.messages.add({ severity: 'success', summary: '已儲存', detail: request.userId });
        const open = () => void this.router.navigate(['/app-users', request.userId]);
        const initial = result?.initialPassword;
        if (initial) this.showInitialPassword(initial, open);
        else open();
      },
      error: (err) => {
        this.saving.set(false);
        toastHttpError(this.messages, '儲存失敗', err);
      },
    });
  }

  /** Admin only (the API enforces it too): confirm, then reset the edited user's password to a new one-time password. */
  confirmResetPassword(): void {
    const userId = this.id();
    if (!userId || !this.isAdmin()) return;
    const userName = this.form.controls.userName.value.trim();

    this.confirm.confirm({
      header: '重設密碼',
      message: `確定要將使用者「${userName ? `${userName}（${userId}）` : userId}」的密碼重設嗎？系統會產生一組一次性密碼，只顯示一次。`,
      icon: 'pi pi-exclamation-triangle',
      acceptButtonProps: { label: '重設', severity: 'danger' },
      rejectButtonProps: { label: '取消', severity: 'secondary', outlined: true },
      accept: () => this.resetPassword(userId),
    });
  }

  private resetPassword(userId: string): void {
    this.resetting.set(true);
    this.service.resetPassword(userId).subscribe({
      next: (result) => {
        this.resetting.set(false);
        this.messages.add({ severity: 'success', summary: '已重設密碼', detail: userId });
        this.showInitialPassword(result.initialPassword);
      },
      error: (err) => {
        this.resetting.set(false);
        toastHttpError(this.messages, '重設密碼失敗', err);
      },
    });
  }

  private showInitialPassword(password: string, afterClose: (() => void) | null = null): void {
    this.afterPasswordDialog = afterClose;
    this.initialPassword.set(password);
  }

  /** Copies the one-time password; the clipboard may be unavailable (insecure context), so a failure is only reported. */
  copyInitialPassword(): void {
    const password = this.initialPassword();
    if (!password) return;
    navigator.clipboard?.writeText(password).then(
      () => this.messages.add({ severity: 'success', summary: '已複製' }),
      () => this.messages.add({ severity: 'warn', summary: '無法複製，請手動選取' }),
    );
  }

  /** Hides and forgets the one-time password, then continues (e.g. to the view page after create). */
  closePasswordDialog(): void {
    this.initialPassword.set(null);
    const next = this.afterPasswordDialog;
    this.afterPasswordDialog = null;
    next?.();
  }

  cancel(): void {
    const id = this.id();
    void this.router.navigate(id ? ['/app-users', id] : ['/app-users']);
  }

  private patch(user: AppUser): void {
    this.pkid = user.pkid;
    this.auditPkid.set(user.pkid);
    this.form.patchValue({
      userId: user.userId,
      userName: user.userName,
      isActive: user.isActive,
      roleIds: user.roles.map((r) => r.roleId),
    });
  }
}
