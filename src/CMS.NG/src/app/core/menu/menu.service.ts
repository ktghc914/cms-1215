import { HttpClient } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { Subscription } from 'rxjs';

import { environment } from '@env/environment';
import { AuthService } from '../auth/auth.service';
import { MyMenuGroup } from './menu.model';

export const MY_MENU_URL = `${environment.apiBaseUrl}/menu/mine`;

/**
 * The signed-in user's menu (GET /api/menu/mine, already filtered by the API), in memory only — never in
 * browser storage. Fetched whenever a token appears (app start incl. a refresh, or login) and cleared when it
 * goes (logout / 401). A failed fetch leaves an empty tree; the 5xx toast comes from `authInterceptor`.
 */
@Injectable({ providedIn: 'root' })
export class MenuService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);

  private readonly _tree = signal<MyMenuGroup[]>([]);
  private readonly _loaded = signal(false);
  private request?: Subscription;

  /** Ordered groups, each with its ordered items. */
  readonly tree = this._tree.asReadonly();
  /** True once the latest fetch has finished (successfully or not). */
  readonly loaded = this._loaded.asReadonly();

  /** Only a new token matters (a UserName change keeps it), so renaming yourself doesn't refetch. */
  private readonly token = computed(() => this.auth.profile()?.accessToken ?? null);

  constructor() {
    effect(() => {
      const token = this.token();
      untracked(() => (token ? this.reload() : this.clear()));
    });
  }

  /** Fetches the menu again (e.g. after an administrator changes it); the current tree stays until it arrives. */
  reload(): void {
    if (!this.auth.isAuthenticated()) {
      this.clear();
      return;
    }
    this.request?.unsubscribe();
    this._loaded.set(false);
    this.request = this.http.get<MyMenuGroup[]>(MY_MENU_URL).subscribe({
      next: (tree) => this.finish(tree),
      error: () => this.finish([]),
    });
  }

  private finish(tree: MyMenuGroup[]): void {
    this._tree.set(tree);
    this._loaded.set(true);
  }

  private clear(): void {
    this.request?.unsubscribe();
    this.request = undefined;
    this._tree.set([]);
    this._loaded.set(false);
  }
}
