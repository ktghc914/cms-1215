import { DecimalPipe } from '@angular/common';
import { Component, OnInit, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ChipModule } from 'primeng/chip';

import { toastHttpError } from '../../../core/http-error';
import { QrCode } from '../../../core/qr-code/qr-code';
import { RowAuditBadgeComponent } from '../../../core/row-audit/row-audit-badge';
import { Course, LONG_TEXT_FIELDS, courseShowUrl } from '../course.model';
import { CourseService } from '../course.service';
import { CoursePdfService } from '../course-pdf/course-pdf.service';
import { PdfExportError } from '../course-pdf/pdf-export-error';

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
  private readonly pdf = inject(CoursePdfService);

  /** Route param `:id` (pkid), bound via withComponentInputBinding. */
  readonly id = input.required<string>();

  readonly course = signal<Course | null>(null);
  readonly loading = signal(true);
  /** True while the PDF flyer is being generated; further clicks are ignored. */
  readonly exporting = signal(false);
  readonly longTextFields = LONG_TEXT_FIELDS;
  readonly showUrl = courseShowUrl;

  /** 存成 PDF: a failure shows one toast with the stable error code; success needs none (the download is the feedback). */
  async exportPdf(): Promise<void> {
    const course = this.course();
    if (!course || this.exporting()) return;
    this.exporting.set(true);
    try {
      await this.pdf.download(course);
    } catch (err) {
      const code = err instanceof PdfExportError ? err.code : 'PDF_RENDER';
      this.messages.add({
        severity: 'error',
        summary: '存成 PDF 失敗',
        detail: `無法產生 PDF，請稍後再試（錯誤代碼 ${code}）`,
      });
    } finally {
      this.exporting.set(false);
    }
  }

  ngOnInit(): void {
    this.service.getById(Number(this.id())).subscribe({
      next: (course) => {
        this.course.set(course);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        toastHttpError(this.messages, '讀取失敗', err);
        void this.router.navigate(['/courses']);
      },
    });
  }
}
