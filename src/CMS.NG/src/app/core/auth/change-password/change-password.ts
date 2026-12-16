import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';

import { httpErrorMessage } from '../../http-error';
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
    this.auth.changePassword(this.form.getRawValue()).subscribe({
      next: () => {
        this.saving.set(false);
        this.form.reset();
        this.messages.add({ severity: 'success', summary: '密碼已變更', detail: 'Password changed.' });
      },
      error: (err: unknown) => {
        this.saving.set(false);
        // A wrong current password is a 400 (never 401, which would sign the user out): flag the field.
        if (err instanceof HttpErrorResponse && err.status === 400 && err.error?.errors?.CurrentPassword) {
          this.form.controls.currentPassword.setErrors({ incorrect: true });
        }
        this.messages.add({ severity: 'error', summary: '變更密碼失敗', detail: httpErrorMessage(err) });
      },
    });
  }
}
