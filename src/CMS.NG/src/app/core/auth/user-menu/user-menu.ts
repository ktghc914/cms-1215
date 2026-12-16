import { Component, inject } from '@angular/core';

import { AuthService } from '../auth.service';

/** Topbar end: signed-in UserName + 登出 (clears session storage, back to /login). */
@Component({
  selector: 'app-user-menu',
  template: `
    <span class="user" [title]="auth.profile()?.userId ?? ''">
      <i class="pi pi-user"></i>
      <span class="user-name">{{ auth.userName() }}</span>
    </span>
    <button type="button" class="logout-button" (click)="auth.logout()" aria-label="登出">
      <i class="pi pi-sign-out"></i>
      <span class="logout-text">登出</span>
    </button>
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      margin-left: auto;
      min-width: 0;
    }
    .user {
      display: flex;
      align-items: center;
      gap: 0.45rem;
      min-width: 0;
      font-size: 0.93rem;
    }
    .user-name {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .logout-button {
      display: flex;
      align-items: center;
      gap: 0.4rem;
      padding: 0.4rem 0.75rem;
      border: 1px solid rgba(255, 255, 255, 0.6);
      border-radius: 6px;
      background: transparent;
      color: inherit;
      font: inherit;
      font-size: 0.9rem;
      cursor: pointer;
    }
    .logout-button:hover {
      background: rgba(255, 255, 255, 0.15);
    }
    .logout-button:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 2px;
    }
    @media (max-width: 991px) {
      .logout-text {
        display: none;
      }
    }
  `,
})
export class UserMenu {
  protected readonly auth = inject(AuthService);
}
