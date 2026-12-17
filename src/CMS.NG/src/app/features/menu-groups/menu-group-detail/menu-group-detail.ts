import { Component, OnInit, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';

import { toastHttpError } from '../../../core/http-error';
import { zhEnLabel } from '../../../core/menu/menu.model';
import { RowAuditBadgeComponent } from '../../../core/row-audit/row-audit-badge';
import { MenuGroup } from '../menu-group.model';
import { MenuGroupService } from '../menu-group.service';

@Component({
  selector: 'app-menu-group-detail',
  imports: [RowAuditBadgeComponent, RouterLink, ButtonModule, TableModule, TagModule],
  templateUrl: './menu-group-detail.html',
  styleUrl: './menu-group-detail.scss',
})
export class MenuGroupDetail implements OnInit {
  private readonly service = inject(MenuGroupService);
  private readonly router = inject(Router);
  private readonly messages = inject(MessageService);
  protected readonly zhEnLabel = zhEnLabel;

  /** Route param `:id` (MenuGroupId), bound via withComponentInputBinding. */
  readonly id = input.required<string>();

  readonly group = signal<MenuGroup | null>(null);
  readonly loading = signal(true);

  ngOnInit(): void {
    this.service.getById(this.id()).subscribe({
      next: (group) => {
        this.group.set(group);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        toastHttpError(this.messages, '讀取失敗', err);
        void this.router.navigate(['/menu-groups']);
      },
    });
  }
}
