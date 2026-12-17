import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { By } from '@angular/platform-browser';
import { Router, RouterLink, provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { toDataURL } from 'qrcode';
import { NEVER, of, throwError } from 'rxjs';

import { provideRowAuditStub, rowAuditBadgeInputs } from '../../../core/row-audit/testing';
import { QR_OPTIONS } from '../../../core/qr-code/qr-code';
import { clickDownload, loadImage, waitFor } from '../../../core/qr-code/testing';
import { courseShowUrl } from '../course.model';
import { CourseService } from '../course.service';
import { CoursePdfService } from '../course-pdf/course-pdf.service';
import { PdfExportError } from '../course-pdf/pdf-export-error';
import { COURSES, COURSE_DETAIL } from '../testing';
import { CourseDetail } from './course-detail';

describe('CourseDetail', () => {
  let fixture: ComponentFixture<CourseDetail>;
  let service: jasmine.SpyObj<CourseService>;
  let pdf: jasmine.SpyObj<CoursePdfService>;

  function create(id: string): HTMLElement {
    fixture = TestBed.createComponent(CourseDetail);
    fixture.componentRef.setInput('id', id);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const text = (el: HTMLElement, id: string) =>
    el.querySelector(`[data-testid=${id}]`)?.textContent?.trim();

  beforeEach(async () => {
    service = jasmine.createSpyObj<CourseService>('CourseService', ['getById']);
    pdf = jasmine.createSpyObj<CoursePdfService>('CoursePdfService', ['download']);
    pdf.download.and.resolveTo();

    await TestBed.configureTestingModule({
      imports: [CourseDetail],
      providers: [
        provideRowAuditStub(),
        provideRouter([]),
        provideNoopAnimations(),
        providePrimeNG(),
        MessageService,
        { provide: CourseService, useValue: service },
        { provide: CoursePdfService, useValue: pdf },
      ],
    }).compileComponents();
  });

  it('loads the course by numeric id and renders fields, FK labels and long text', () => {
    service.getById.and.returnValue(of(structuredClone(COURSE_DETAIL)));

    const el = create('100');

    expect(service.getById).toHaveBeenCalledWith(100);
    expect(text(el, 'pkid')).toBe('100');
    expect(text(el, 'title')).toBe('Azure 基礎');
    expect(text(el, 'officialTitle')).toBe('Microsoft Azure Fundamentals');
    expect(text(el, 'partner')).toBe('Microsoft');
    expect(text(el, 'courseGroup')).toBe('ITIL系列認證');
    expect(text(el, 'publishStatus')).toBe('上架中');
    expect(text(el, 'scheduleOn')).toBe('2025-01-10');
    expect(text(el, 'scheduleOff')).toBe('2035-01-10');
    expect(text(el, 'listPrice')).toBe('9,000');
    expect(text(el, 'learningCredit')).toBe('1.5');
    expect(text(el, 'canRepeat')).toBe('是');
    expect(text(el, 'outline')).toBe('第一章\n第二章');
    expect(text(el, 'note')).toBe('—');
    expect(text(el, 'faqCount')).toBe('2');
  });

  it('renders certifications and job categories as chips', () => {
    service.getById.and.returnValue(of(structuredClone(COURSE_DETAIL)));

    const el = create('100');

    expect(el.querySelectorAll('[data-testid=certifications] p-chip').length).toBe(1);
    expect(text(el, 'certifications')).toContain('Microsoft Certified Technology Speclist');
    expect(el.querySelectorAll('[data-testid=jobCategories] p-chip').length).toBe(2);
  });

  it('shows a dash for a null course group and empty-state text for no n-n links', () => {
    service.getById.and.returnValue(
      of({ ...structuredClone(COURSES[0]), certifications: [], jobCategories: [] }),
    );

    const el = create('101');

    expect(text(el, 'courseGroup')).toBe('—');
    expect(el.textContent).toContain('未設定對應認證');
    expect(el.textContent).toContain('未設定職務類別');
  });

  it('links FK labels and the edit button', () => {
    service.getById.and.returnValue(of(structuredClone(COURSE_DETAIL)));

    create('100');

    const urls = fixture.debugElement
      .queryAll(By.directive(RouterLink))
      .map((de) => de.injector.get(RouterLink).urlTree?.toString());
    expect(urls).toContain('/partners/1');
    expect(urls).toContain('/course-groups/15');
    expect(urls).toContain('/publish-statuses/2');
    expect(urls).toContain('/courses/100/edit');
  });

  it('does not render child link buttons (FAQ / RelatedLink / HotCourse not built yet)', () => {
    service.getById.and.returnValue(of(structuredClone(COURSE_DETAIL)));

    const el = create('100');

    expect(el.textContent).not.toContain('查看');
  });

  describe('QR code in 基本資料', () => {
    const EXPECTED_URL = 'https://www.uuu.com.tw/Course/Show/100/AZ-900';

    async function createWithQr(): Promise<HTMLElement> {
      service.getById.and.returnValue(of(structuredClone(COURSE_DETAIL)));
      const el = create('100');
      await waitFor(
        () => el.querySelector('[data-testid=qrImage]') || (fixture.detectChanges(), null),
      );
      return el;
    }

    it('sits in the 基本資料 card', async () => {
      const el = await createWithQr();

      const card = el.querySelector('app-qr-code')!.closest('section')!;
      expect(card.querySelector('h2')?.textContent?.trim()).toBe('基本資料');
    });

    it('encodes the Course/Show URL built from pkid and CourseId', async () => {
      const el = await createWithQr();

      expect(el.querySelector('[data-testid=qrUrl]')?.getAttribute('href')).toBe(EXPECTED_URL);
      expect(el.querySelector('[data-testid=qrImage]')?.getAttribute('src')).toBe(
        await toDataURL(EXPECTED_URL, QR_OPTIONS),
      );
    });

    it('shows the CourseId as the QR title', async () => {
      const el = await createWithQr();

      expect(text(el, 'qrTitle')).toBe('AZ-900');
    });

    it('downloads a PNG image named after the CourseId', async () => {
      const el = await createWithQr();
      const { href, download } = await clickDownload(
        el.querySelector<HTMLButtonElement>('[data-testid=qrDownload] button')!,
      );

      expect(download).toBe('AZ-900-qrcode.png');
      expect(href).toMatch(/^data:image\/png;base64,/);
      expect((await loadImage(href)).naturalWidth).toBeGreaterThan(0);
    });

    it('courseShowUrl trims and URL-encodes the CourseId', () => {
      expect(courseShowUrl({ pkid: 7, courseId: 'C# 101  ' })).toBe(
        'https://www.uuu.com.tw/Course/Show/7/C%23%20101',
      );
    });
  });

  describe('存成 PDF button', () => {
    const exportButton = (el: HTMLElement) =>
      el.querySelector<HTMLElement>('[data-testid=exportPdf]');
    const nativeButton = (el: HTMLElement) =>
      el.querySelector<HTMLButtonElement>('[data-testid=exportPdf] button');

    /** Lets the component's awaited export (and its finally) run, then re-renders. */
    async function settle(): Promise<void> {
      await fixture.whenStable();
      fixture.detectChanges();
    }

    it('is hidden while the course is loading', () => {
      service.getById.and.returnValue(NEVER);

      const el = create('100');

      expect(exportButton(el)).toBeNull();
    });

    it('is hidden when the course fails to load', () => {
      service.getById.and.returnValue(throwError(() => new Error('404')));
      spyOn(TestBed.inject(Router), 'navigate');

      const el = create('99');

      expect(exportButton(el)).toBeNull();
    });

    it('is shown once the course has loaded, labelled 存成 PDF with the PDF icon', () => {
      service.getById.and.returnValue(of(structuredClone(COURSE_DETAIL)));

      const el = create('100');

      expect(exportButton(el)?.textContent).toContain('存成 PDF');
      expect(el.querySelector('[data-testid=exportPdf] .pi-file-pdf')).not.toBeNull();
    });

    it('exports the loaded course without refetching it and shows no toast on success', async () => {
      service.getById.and.returnValue(of(structuredClone(COURSE_DETAIL)));
      const el = create('100');
      const toast = spyOn(TestBed.inject(MessageService), 'add');

      nativeButton(el)!.click();
      await settle();

      expect(pdf.download).toHaveBeenCalledOnceWith(fixture.componentInstance.course()!);
      expect(service.getById).toHaveBeenCalledTimes(1);
      expect(toast).not.toHaveBeenCalled();
    });

    it('shows the spinner and is disabled while exporting, then recovers', async () => {
      service.getById.and.returnValue(of(structuredClone(COURSE_DETAIL)));
      let finish!: () => void;
      pdf.download.and.returnValue(new Promise<void>((resolve) => (finish = resolve)));
      const el = create('100');

      nativeButton(el)!.click();
      fixture.detectChanges();

      expect(fixture.componentInstance.exporting()).toBeTrue();
      expect(nativeButton(el)!.disabled).toBeTrue();
      expect(el.querySelector('[data-testid=exportPdf] .p-button-loading-icon')).not.toBeNull();
      expect(exportButton(el)?.textContent).toContain('存成 PDF'); // label unchanged

      finish();
      await settle();

      expect(fixture.componentInstance.exporting()).toBeFalse();
      expect(nativeButton(el)!.disabled).toBeFalse();
    });

    it('ignores a second export while one is in flight', async () => {
      service.getById.and.returnValue(of(structuredClone(COURSE_DETAIL)));
      let finish!: () => void;
      pdf.download.and.returnValue(new Promise<void>((resolve) => (finish = resolve)));
      create('100');

      const first = fixture.componentInstance.exportPdf();
      await fixture.componentInstance.exportPdf();
      finish();
      await first;

      expect(pdf.download).toHaveBeenCalledTimes(1);
    });

    it('toasts one plain error with the error code and re-enables the button on failure', async () => {
      service.getById.and.returnValue(of(structuredClone(COURSE_DETAIL)));
      pdf.download.and.rejectWith(new PdfExportError('font', new Error('404')));
      const el = create('100');
      const toast = spyOn(TestBed.inject(MessageService), 'add');

      nativeButton(el)!.click();
      await settle();

      expect(toast).toHaveBeenCalledOnceWith({
        severity: 'error',
        summary: '存成 PDF 失敗',
        detail: '無法產生 PDF，請稍後再試（錯誤代碼 PDF_FONT）',
      });
      expect(nativeButton(el)!.disabled).toBeFalse();
    });

    it('falls back to PDF_RENDER in the toast for an unexpected error', async () => {
      service.getById.and.returnValue(of(structuredClone(COURSE_DETAIL)));
      pdf.download.and.rejectWith(new TypeError('boom'));
      create('100');
      const toast = spyOn(TestBed.inject(MessageService), 'add');

      await fixture.componentInstance.exportPdf();

      expect(toast.calls.mostRecent().args[0].detail).toContain('PDF_RENDER');
      expect(fixture.componentInstance.exporting()).toBeFalse();
    });
  });

  it('navigates back to the list when the course is not found', () => {
    service.getById.and.returnValue(throwError(() => new Error('404')));
    const router = TestBed.inject(Router);
    spyOn(router, 'navigate');

    create('99');

    expect(router.navigate).toHaveBeenCalledWith(['/courses']);
  });

  it('shows the 異動紀錄 badge for this record in the header', () => {
    service.getById.and.returnValue(of(structuredClone(COURSE_DETAIL)));

    create(String(COURSE_DETAIL.pkid));

    expect(rowAuditBadgeInputs(fixture)).toEqual({ tableName: 'Course', pkid: COURSE_DETAIL.pkid });
  });

  it('shows no 異動紀錄 badge while the record is loading', () => {
    service.getById.and.returnValue(NEVER);

    create(String(COURSE_DETAIL.pkid));

    expect(rowAuditBadgeInputs(fixture)).toBeNull();
  });
});
