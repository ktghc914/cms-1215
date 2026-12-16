import { Component, OnInit, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ChipModule } from 'primeng/chip';

import { httpErrorMessage } from '../../../core/http-error';
import { appUserLabel } from '../../../core/lookup.service';
import { RowAuditBadgeComponent } from '../../../core/row-audit/row-audit-badge';
import { AppRole } from '../app-role.model';
import { AppRoleService } from '../app-role.service';

@Component({
  selector: 'app-app-role-detail',
  imports: [RowAuditBadgeComponent, RouterLink, ButtonModule, ChipModule],
  templateUrl: './app-role-detail.html',
  styleUrl: './app-role-detail.scss',
})
export class AppRoleDetail implements OnInit {
  private readonly service = inject(AppRoleService);
  private readonly router = inject(Router);
  private readonly messages = inject(MessageService);

  /** Route param `:id` (RoleId), bound via withComponentInputBinding. */
  readonly id = input.required<string>();

  readonly role = signal<AppRole | null>(null);
  readonly loading = signal(true);
  readonly userLabel = appUserLabel;

  ngOnInit(): void {
    this.service.getById(this.id()).subscribe({
      next: (role) => {
        this.role.set(role);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.messages.add({ severity: 'error', summary: '讀取失敗', detail: httpErrorMessage(err) });
        this.router.navigate(['/app-roles']);
      },
    });
  }
}
