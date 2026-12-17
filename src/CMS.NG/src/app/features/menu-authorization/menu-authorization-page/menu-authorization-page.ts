import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { SelectModule } from 'primeng/select';
import { TagModule } from 'primeng/tag';

import { ADMIN_ROLE } from '../../../core/auth/auth.service';
import { toastHttpError } from '../../../core/http-error';
import { LookupService, appRoleLabel } from '../../../core/lookup.service';
import { MenuService } from '../../../core/menu/menu.service';
import { AppRoleLookup } from '../../app-users/app-user.model';
import { MenuAuthorization, MenuAuthorizationGroup } from '../menu-authorization.model';
import { MenuAuthorizationService } from '../menu-authorization.service';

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
  /** `?roleId=` (from AppRole detail): preselects that role. */
  readonly roleId = input<string>();

  readonly selectedRoleId = signal<string | null>(null);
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
            .filter((r) => !isAdmin(r.roleId))
            .map((r) => ({ ...r, label: appRoleLabel(r) })),
        ),
      error: (err) => toastHttpError(this.messages, '讀取失敗', err),
    });

    const preset = this.roleId()?.trim();
    if (preset && !isAdmin(preset)) this.selectRole(preset);
  }

  selectRole(roleId: string | null): void {
    this.selectedRoleId.set(roleId);
    this.authorization.set(null);
    this.selected.set(new Set());
    if (!roleId) return;

    this.loading.set(true);
    this.service.get(roleId).subscribe({
      next: (auth) => {
        if (this.selectedRoleId() !== roleId) return; // a later pick won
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
    const roleId = this.selectedRoleId();
    if (!roleId || !this.canSave()) return;

    const menuItemIds = [...this.selected()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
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

/** Admin sees every menu item, so its grants aren't edited here. */
function isAdmin(roleId: string): boolean {
  return roleId.toLowerCase() === ADMIN_ROLE.toLowerCase();
}
