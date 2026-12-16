import { NgTemplateOutlet } from '@angular/common';
import { Component, OnInit, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { TagModule } from 'primeng/tag';

import { httpErrorMessage } from '../../../core/http-error';
import { RowAuditBadgeComponent } from '../../../core/row-audit/row-audit-badge';
import { PublishStatus } from '../publish-status.model';
import { PublishStatusService } from '../publish-status.service';

@Component({
  selector: 'app-publish-status-detail',
  imports: [RowAuditBadgeComponent, NgTemplateOutlet, RouterLink, ButtonModule, TagModule],
  templateUrl: './publish-status-detail.html',
  styleUrl: './publish-status-detail.scss',
})
export class PublishStatusDetail implements OnInit {
  private readonly service = inject(PublishStatusService);
  private readonly router = inject(Router);
  private readonly messages = inject(MessageService);

  /** Route param `:id` (pkid), bound via withComponentInputBinding. */
  readonly id = input.required<string>();

  readonly status = signal<PublishStatus | null>(null);
  readonly loading = signal(true);

  ngOnInit(): void {
    this.service.getById(Number(this.id())).subscribe({
      next: (status) => {
        this.status.set(status);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.messages.add({ severity: 'error', summary: '讀取失敗', detail: httpErrorMessage(err) });
        this.router.navigate(['/publish-statuses']);
      },
    });
  }
}
