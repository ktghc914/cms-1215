import { Component, OnInit, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';

import { httpErrorMessage } from '../../../core/http-error';
import { RowAuditBadgeComponent } from '../../../core/row-audit/row-audit-badge';
import { CourseGroup } from '../course-group.model';
import { CourseGroupService } from '../course-group.service';

@Component({
  selector: 'app-course-group-detail',
  imports: [RowAuditBadgeComponent, RouterLink, ButtonModule],
  templateUrl: './course-group-detail.html',
  styleUrl: './course-group-detail.scss',
})
export class CourseGroupDetail implements OnInit {
  private readonly service = inject(CourseGroupService);
  private readonly router = inject(Router);
  private readonly messages = inject(MessageService);

  /** Route param `:id` (pkid), bound via withComponentInputBinding. */
  readonly id = input.required<string>();

  readonly courseGroup = signal<CourseGroup | null>(null);
  readonly loading = signal(true);

  ngOnInit(): void {
    this.service.getById(Number(this.id())).subscribe({
      next: (group) => {
        this.courseGroup.set(group);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.messages.add({ severity: 'error', summary: '讀取失敗', detail: httpErrorMessage(err) });
        this.router.navigate(['/course-groups']);
      },
    });
  }
}
