import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ChipModule } from 'primeng/chip';
import { InputTextModule } from 'primeng/inputtext';

import { httpErrorMessage } from '../../http-error';
import { AuthService, UserProfile } from '../auth.service';
import { ChangePassword } from '../change-password/change-password';

/** Not blank after trimming (Validators.required lets "   " through). */
const notBlank = Validators.pattern(/\S/);

/** My Profile: the signed-in user's UserId and roles (read-only) and UserName (editable). */
@Component({
  selector: 'app-profile',
  imports: [ReactiveFormsModule, ButtonModule, ChipModule, InputTextModule, ChangePassword],
  templateUrl: './profile.html',
  styleUrl: './profile.scss',
})
export class Profile implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly messages = inject(MessageService);

  readonly profile = signal<UserProfile | null>(null);
  readonly saving = signal(false);

  readonly form = this.fb.nonNullable.group({
    userName: ['', [Validators.required, notBlank, Validators.maxLength(200)]],
  });

  ngOnInit(): void {
    this.auth.getProfile().subscribe({
      next: (p) => this.load(p),
      error: (err) =>
        this.messages.add({ severity: 'error', summary: '讀取失敗', detail: httpErrorMessage(err) }),
    });
  }

  showError(): boolean {
    const control = this.form.controls.userName;
    return control.invalid && (control.touched || control.dirty);
  }

  save(): void {
    // Trim first so "  " fails validation and the 200-char limit counts the trimmed value.
    const userName = this.form.controls.userName.value.trim();
    this.form.controls.userName.setValue(userName);
    if (this.form.invalid || !this.profile()) {
      this.form.markAllAsTouched();
      return;
    }

    this.saving.set(true);
    this.auth.updateUserName(userName).subscribe({
      next: (p) => {
        this.saving.set(false);
        this.load(p);
        this.messages.add({ severity: 'success', summary: '已儲存', detail: p.userName });
      },
      error: (err) => {
        this.saving.set(false);
        this.messages.add({ severity: 'error', summary: '儲存失敗', detail: httpErrorMessage(err) });
      },
    });
  }

  /** Back to the saved UserName. */
  reset(): void {
    const p = this.profile();
    if (p) this.load(p);
  }

  private load(p: UserProfile): void {
    this.profile.set(p);
    this.form.reset({ userName: p.userName });
  }
}
