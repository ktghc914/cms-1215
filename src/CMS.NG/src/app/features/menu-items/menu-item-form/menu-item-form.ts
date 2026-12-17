import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { Observable, forkJoin, of } from 'rxjs';

import { toastHttpError } from '../../../core/http-error';
import { LookupService } from '../../../core/lookup.service';
import { zhEnLabel } from '../../../core/menu/menu.model';
import { MenuService } from '../../../core/menu/menu.service';
import { RowAuditBadgeComponent } from '../../../core/row-audit/row-audit-badge';
import { IconPicker } from '../../../shared/icon-picker/icon-picker';
import { notBlank } from '../../../shared/validators';
import { MenuGroupLookup, MenuItem, MenuItemRequest } from '../menu-item.model';
import { MenuItemService } from '../menu-item.service';
import { availableRoutes } from '../menu-routes';

@Component({
  selector: 'app-menu-item-form',
  imports: [
    RowAuditBadgeComponent,
    ReactiveFormsModule,
    ButtonModule,
    CheckboxModule,
    IconPicker,
    InputNumberModule,
    InputTextModule,
    SelectModule,
  ],
  templateUrl: './menu-item-form.html',
  styleUrl: './menu-item-form.scss',
})
export class MenuItemForm implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly service = inject(MenuItemService);
  private readonly lookups = inject(LookupService);
  private readonly menu = inject(MenuService);
  private readonly router = inject(Router);
  private readonly messages = inject(MessageService);

  /** Route param `:id` (MenuItemId); undefined on /menu-items/new. */
  readonly id = input<string>();

  readonly isEdit = computed(() => !!this.id());
  readonly saving = signal(false);
  private pkid = 0;
  /** Identity pkid of the loaded record for the 異動紀錄 badge (the PK is a string); null on /new. */
  readonly auditPkid = signal<number | null>(null);

  private readonly groups = signal<MenuGroupLookup[]>([]);
  /** Routes already used by items (including the edited one). */
  private readonly usedRoutes = signal<string[]>([]);
  /** The edited item's own route, kept among the options. */
  private readonly currentRoute = signal<string | null>(null);

  readonly groupOptions = computed(() =>
    this.groups().map((g) => ({ value: g.menuGroupId, label: zhEnLabel(g) })),
  );

  /** Top-level router paths minus routes other items use (the current item's own route stays). */
  readonly routeOptions = computed(() =>
    availableRoutes(this.router.config, this.usedRoutes(), this.currentRoute()),
  );

  readonly form = this.fb.group({
    menuItemId: this.fb.nonNullable.control('', [notBlank, Validators.maxLength(50)]),
    menuGroupId: this.fb.nonNullable.control('', [Validators.required]),
    labelZh: this.fb.nonNullable.control('', [notBlank, Validators.maxLength(100)]),
    labelEn: this.fb.nonNullable.control('', [notBlank, Validators.maxLength(100)]),
    route: this.fb.nonNullable.control('', [
      Validators.required,
      Validators.maxLength(200),
      Validators.pattern(/^\/.*/),
    ]),
    icon: this.fb.control<string | null>(null, [Validators.maxLength(100)]),
    sortOrder: this.fb.nonNullable.control(0, [Validators.required]),
    isActive: this.fb.nonNullable.control(true),
  });

  ngOnInit(): void {
    const id = this.id();
    if (id) {
      this.form.controls.menuItemId.disable(); // PK is immutable
    }

    forkJoin({
      groups: this.lookups.menuGroups(),
      items: this.service.getAll(),
      item: id ? this.service.getById(id) : of(null),
    }).subscribe({
      next: ({ groups, items, item }) => {
        this.groups.set(groups);
        this.usedRoutes.set(items.map((i) => i.route));
        if (item) this.patch(item);
      },
      error: (err) => {
        toastHttpError(this.messages, '讀取失敗', err);
        if (id) void this.router.navigate(['/menu-items']);
      },
    });
  }

  showError(name: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[name];
    return control.invalid && (control.touched || control.dirty);
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const value = this.form.getRawValue();
    const request: MenuItemRequest = {
      pkid: this.pkid,
      menuItemId: value.menuItemId.trim(),
      menuGroupId: value.menuGroupId,
      labelZh: value.labelZh.trim(),
      labelEn: value.labelEn.trim(),
      route: value.route.trim(),
      icon: value.icon?.trim() || null,
      sortOrder: value.sortOrder ?? 0,
      isActive: value.isActive,
    };

    this.saving.set(true);
    const call: Observable<unknown> = this.isEdit()
      ? this.service.update(request)
      : this.service.create(request);
    call.subscribe({
      next: () => {
        this.saving.set(false);
        this.messages.add({ severity: 'success', summary: '已儲存', detail: request.menuItemId });
        this.menu.reload();
        void this.router.navigate(['/menu-items', request.menuItemId]);
      },
      error: (err) => {
        this.saving.set(false);
        toastHttpError(this.messages, '儲存失敗', err);
      },
    });
  }

  cancel(): void {
    const id = this.id();
    void this.router.navigate(id ? ['/menu-items', id] : ['/menu-items']);
  }

  private patch(item: MenuItem): void {
    this.pkid = item.pkid;
    this.auditPkid.set(item.pkid);
    this.currentRoute.set(item.route);
    this.form.patchValue({
      menuItemId: item.menuItemId,
      menuGroupId: item.menuGroupId,
      labelZh: item.labelZh,
      labelEn: item.labelEn,
      route: item.route,
      icon: item.icon,
      sortOrder: item.sortOrder,
      isActive: item.isActive,
    });
  }
}
