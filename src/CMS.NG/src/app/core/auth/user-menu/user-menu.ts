import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

import { AuthService } from '../auth.service';

export const PROFILE_ROUTE = '/profile';
export const PROFILE_LABEL = '我的資料 My Profile';

/** Topbar end: signed-in UserName (links to My Profile) + 登出 (clears session storage, back to /login). */
@Component({
  selector: 'app-user-menu',
  imports: [RouterLink, RouterLinkActive],
  template: `
    <a
      class="user profile-link"
      [routerLink]="profileRoute"
      routerLinkActive="active"
      [title]="profileLabel + ' (' + (auth.profile()?.userId ?? '') + ')'"
      [attr.aria-label]="profileLabel"
    >
      <i class="pi pi-user"></i>
      <span class="user-name">{{ auth.userName() }}</span>
    </a>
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
      padding: 0.4rem 0.6rem;
      border-radius: 6px;
      color: inherit;
      text-decoration: none;
      font-size: 0.93rem;
    }
    .user:hover,
    .user.active {
      background: rgba(255, 255, 255, 0.15);
    }
    .user:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 2px;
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
  protected readonly profileRoute = PROFILE_ROUTE;
  protected readonly profileLabel = PROFILE_LABEL;
}
