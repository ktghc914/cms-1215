import { DecimalPipe } from '@angular/common';
import { Component, OnInit, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ChipModule } from 'primeng/chip';

import { httpErrorMessage } from '../../../core/http-error';
import { QrCode } from '../../../core/qr-code/qr-code';
import { RowAuditBadgeComponent } from '../../../core/row-audit/row-audit-badge';
import { Course, LONG_TEXT_FIELDS, courseShowUrl } from '../course.model';
import { CourseService } from '../course.service';

@Component({
  selector: 'app-course-detail',
  imports: [RowAuditBadgeComponent, DecimalPipe, RouterLink, ButtonModule, ChipModule, QrCode],
  templateUrl: './course-detail.html',
  styleUrl: './course-detail.scss',
})
export class CourseDetail implements OnInit {
  private readonly service = inject(CourseService);
  private readonly router = inject(Router);
  private readonly messages = inject(MessageService);

  /** Route param `:id` (pkid), bound via withComponentInputBinding. */
  readonly id = input.required<string>();

  readonly course = signal<Course | null>(null);
  readonly loading = signal(true);
  readonly longTextFields = LONG_TEXT_FIELDS;
  readonly showUrl = courseShowUrl;

  ngOnInit(): void {
    this.service.getById(Number(this.id())).subscribe({
      next: (course) => {
        this.course.set(course);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.messages.add({ severity: 'error', summary: '讀取失敗', detail: httpErrorMessage(err) });
        this.router.navigate(['/courses']);
      },
    });
  }
}
