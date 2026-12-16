import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { SelectModule } from 'primeng/select';
import { TagModule } from 'primeng/tag';

import { toastHttpError } from '../../../core/http-error';
import { LookupService, appRoleLabel } from '../../../core/lookup.service';
import { MenuService } from '../../../core/menu/menu.service';
import { AppRoleLookup } from '../../app-users/app-user.model';
import { MenuAuthorization, MenuAuthorizationGroup } from '../menu-authorization.model';
import { MenuAuthorizationService } from '../menu-authorization.service';

/** Admin sees every menu item, so its grants aren't edited here. */
export const ADMIN_ROLE = 'Admin';

/** 選單權限: pick a role, tick the menu items it may see, save the whole set. */
@Component({
  selector: 'app-menu-authorization-page',
  imports: [FormsModule, ButtonModule, CheckboxModule, SelectModule, TagModule],
  templateUrl: './menu-authorization-page.html',
  styleUrl: './menu-authorization-page.scss',
})
export class MenuAuthorizationPage implements OnInit {
  private readonly service = inject(MenuAuthorizationService);
  private readonly lookups = inject(LookupService);
  private readonly menu = inject(MenuService);
  private readonly messages = inject(MessageService);

  readonly roles = signal<(AppRoleLookup & { label: string })[]>([]);
  readonly roleId = signal<string | null>(null);
  readonly authorization = signal<MenuAuthorization | null>(null);
  readonly selected = signal<ReadonlySet<string>>(new Set());
  readonly loading = signal(false);
  readonly saving = signal(false);

  readonly canSave = computed(() => !!this.authorization() && !this.loading() && !this.saving());

  ngOnInit(): void {
    this.lookups.appRoles().subscribe({
      next: (roles) =>
        this.roles.set(
          roles
            .filter((r) => r.roleId.toLowerCase() !== ADMIN_ROLE.toLowerCase())
            .map((r) => ({ ...r, label: appRoleLabel(r) })),
        ),
      error: (err) => toastHttpError(this.messages, '讀取失敗', err),
    });
  }

  selectRole(roleId: string | null): void {
    this.roleId.set(roleId);
    this.authorization.set(null);
    this.selected.set(new Set());
    if (!roleId) return;

    this.loading.set(true);
    this.service.get(roleId).subscribe({
      next: (auth) => {
        if (this.roleId() !== roleId) return; // a later pick won
        this.authorization.set(auth);
        this.selected.set(new Set(auth.menuItemIds));
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        toastHttpError(this.messages, '讀取失敗', err);
      },
    });
  }

  isSelected(menuItemId: string): boolean {
    return this.selected().has(menuItemId);
  }

  groupState(group: MenuAuthorizationGroup): 'all' | 'some' | 'none' {
    const count = group.items.filter((i) => this.selected().has(i.menuItemId)).length;
    if (count === 0) return 'none';
    return count === group.items.length ? 'all' : 'some';
  }

  toggleItem(menuItemId: string, checked: boolean): void {
    const next = new Set(this.selected());
    if (checked) next.add(menuItemId);
    else next.delete(menuItemId);
    this.selected.set(next);
  }

  /** All selected → clear the group; otherwise select all of it. */
  toggleGroup(group: MenuAuthorizationGroup): void {
    const selectAll = this.groupState(group) !== 'all';
    const next = new Set(this.selected());
    for (const item of group.items) {
      if (selectAll) next.add(item.menuItemId);
      else next.delete(item.menuItemId);
    }
    this.selected.set(next);
  }

  save(): void {
    const roleId = this.roleId();
    if (!roleId || !this.canSave()) return;

    const menuItemIds = [...this.selected()].sort();
    this.saving.set(true);
    this.service.save(roleId, menuItemIds).subscribe({
      next: () => {
        this.saving.set(false);
        this.messages.add({ severity: 'success', summary: '已儲存', detail: roleId });
        this.menu.reload();
      },
      error: (err) => {
        this.saving.set(false);
        toastHttpError(this.messages, '儲存失敗', err);
      },
    });
  }
}
