import { Component, OnInit, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ChipModule } from 'primeng/chip';
import { TagModule } from 'primeng/tag';

import { toastHttpError } from '../../../core/http-error';
import { zhEnLabel } from '../../../core/menu/menu.model';
import { appRoleLabel } from '../../../core/lookup.service';
import { RowAuditBadgeComponent } from '../../../core/row-audit/row-audit-badge';
import { MenuItem } from '../menu-item.model';
import { MenuItemService } from '../menu-item.service';

@Component({
  selector: 'app-menu-item-detail',
  imports: [RowAuditBadgeComponent, RouterLink, ButtonModule, ChipModule, TagModule],
  templateUrl: './menu-item-detail.html',
  styleUrl: './menu-item-detail.scss',
})
export class MenuItemDetail implements OnInit {
  private readonly service = inject(MenuItemService);
  private readonly router = inject(Router);
  private readonly messages = inject(MessageService);
  protected readonly zhEnLabel = zhEnLabel;

  /** Route param `:id` (MenuItemId), bound via withComponentInputBinding. */
  readonly id = input.required<string>();

  readonly item = signal<MenuItem | null>(null);
  readonly loading = signal(true);
  readonly roleLabel = appRoleLabel;

  ngOnInit(): void {
    this.service.getById(this.id()).subscribe({
      next: (item) => {
        this.item.set(item);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        toastHttpError(this.messages, '讀取失敗', err);
        void this.router.navigate(['/menu-items']);
      },
    });
  }
}
