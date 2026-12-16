import { Component, OnInit, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';

import { httpErrorMessage } from '../../../core/http-error';
import { RowAuditBadgeComponent } from '../../../core/row-audit/row-audit-badge';
import { Partner } from '../partner.model';
import { PartnerService } from '../partner.service';

@Component({
  selector: 'app-partner-detail',
  imports: [RowAuditBadgeComponent, RouterLink, ButtonModule],
  templateUrl: './partner-detail.html',
  styleUrl: './partner-detail.scss',
})
export class PartnerDetail implements OnInit {
  private readonly service = inject(PartnerService);
  private readonly router = inject(Router);
  private readonly messages = inject(MessageService);

  /** Route param `:id` (pkid), bound via withComponentInputBinding. */
  readonly id = input.required<string>();

  readonly partner = signal<Partner | null>(null);
  readonly loading = signal(true);

  ngOnInit(): void {
    this.service.getById(Number(this.id())).subscribe({
      next: (partner) => {
        this.partner.set(partner);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.messages.add({ severity: 'error', summary: '讀取失敗', detail: httpErrorMessage(err) });
        this.router.navigate(['/partners']);
      },
    });
  }
}
