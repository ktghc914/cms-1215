import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';

import { toastHttpError } from '../../http-error';
import { AuthService } from '../auth.service';
import {
  PASSWORD_COMPLEXITY_MESSAGE,
  PASSWORD_COMPLEXITY_MESSAGE_EN,
  passwordComplexity,
  passwordsMatch,
} from '../password-policy';

/**
 * 變更密碼 on the My Profile page. Passwords go to the API in plain text over the request only;
 * the API hashes them (no hash ever reaches the UI). Passwords are not trimmed.
 */
@Component({
  selector: 'app-change-password',
  imports: [ReactiveFormsModule, ButtonModule, InputTextModule],
  templateUrl: './change-password.html',
  styleUrl: './change-password.scss',
})
export class ChangePassword {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly messages = inject(MessageService);
  private readonly router = inject(Router);

  /** The forced page: on success go home with the full token. */
  readonly forced = input(false);
  /** The API's reason when it refuses the new password (e.g. it equals the default password). */
  readonly newPasswordError = signal<string | null>(null);

  readonly complexityMessage = PASSWORD_COMPLEXITY_MESSAGE;
  readonly complexityMessageEn = PASSWORD_COMPLEXITY_MESSAGE_EN;
  readonly saving = signal(false);

  readonly form = this.fb.nonNullable.group(
    {
      currentPassword: ['', Validators.required],
      newPassword: ['', [Validators.required, passwordComplexity]],
      confirmNewPassword: ['', Validators.required],
    },
    { validators: passwordsMatch('newPassword', 'confirmNewPassword') },
  );

  /** Show a control's error once the user has touched or typed in it. */
  shown(name: 'currentPassword' | 'newPassword' | 'confirmNewPassword', error: string): boolean {
    const c = this.form.controls[name];
    return (c.touched || c.dirty) && c.hasError(error);
  }

  showMismatch(): boolean {
    const c = this.form.controls.confirmNewPassword;
    return (c.touched || c.dirty) && this.form.hasError('mismatch');
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.saving.set(true);
    this.newPasswordError.set(null);
    this.auth.changePassword(this.form.getRawValue()).subscribe({
      next: () => {
        this.saving.set(false);
        this.form.reset();
        this.messages.add({ severity: 'success', summary: '密碼已變更', detail: 'Password changed.' });
        if (this.forced()) void this.router.navigateByUrl('/');
      },
      error: (err: unknown) => {
        this.saving.set(false);
        // A wrong current password is a 400 (never 401, which would sign the user out): flag the field.
        if (err instanceof HttpErrorResponse && err.status === 400 && err.error?.errors?.CurrentPassword) {
          this.form.controls.currentPassword.setErrors({ incorrect: true });
        }
        const newPasswordMessage = this.apiFieldError(err, 'newPassword');
        if (newPasswordMessage) {
          this.form.controls.newPassword.setErrors({ server: true });
          this.newPasswordError.set(newPasswordMessage);
        }
        toastHttpError(this.messages, '變更密碼失敗', err);
      },
    });
  }

  /** First message of a 400's `errors[field]` (ASP.NET may camel-case or Pascal-case the key). */
  private apiFieldError(err: unknown, field: string): string | null {
    if (!(err instanceof HttpErrorResponse) || err.status !== 400) return null;
    const errors = err.error?.errors as Record<string, string[] | undefined> | undefined;
    const key = Object.keys(errors ?? {}).find((k) => k.toLowerCase() === field.toLowerCase());
    return (key && errors?.[key]?.[0]) || null;
  }
}
