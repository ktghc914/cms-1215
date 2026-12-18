import { Component, inject } from '@angular/core';
import { ButtonModule } from 'primeng/button';

import { AuthService } from '../auth.service';
import { ChangePassword } from '../change-password/change-password';

/**
 * Where a default-password login lands (no sidebar / topbar menu, see App.showShell): the shared change-password
 * form plus 登出 as the only other action. On success the form swaps in the full token and goes home.
 */
@Component({
  selector: 'app-forced-change-password',
  imports: [ButtonModule, ChangePassword],
  template: `
    <div class="forced-page">
      <div class="page-header">
        <h1 class="title">請變更密碼 Change your password</h1>
        <div class="actions">
          <p-button label="登出" icon="pi pi-sign-out" severity="secondary" (onClick)="auth.logout()" />
        </div>
      </div>
      <p class="notice" data-testid="notice">
        您目前使用的是系統指定的一次性密碼或預設密碼，請先設定新密碼才能使用系統。<br />
        You are using a one-time or default password. Choose a new one to continue.
      </p>
      <app-change-password [forced]="true" />
    </div>
  `,
  styles: `
    .forced-page {
      max-width: 40rem;
      margin: 2rem auto;
      padding: 0 1rem;
    }
    .notice {
      color: var(--p-text-muted-color);
    }
  `,
})
export class ForcedChangePassword {
  protected readonly auth = inject(AuthService);
}
