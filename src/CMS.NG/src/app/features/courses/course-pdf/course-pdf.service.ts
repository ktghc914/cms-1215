import { Injectable } from '@angular/core';
import type { TDocumentDefinitions, TFontDictionary } from 'pdfmake/interfaces';
import { toDataURL } from 'qrcode';

import { QR_OPTIONS } from '../../../core/qr-code/qr-code';
import { Course, courseShowUrl } from '../course.model';
import { FLYER_FONT, buildCourseFlyer } from './course-flyer';
import { loadFlyerFont } from './flyer-font';
import { PdfExportError, PdfExportStage, toError } from './pdf-export-error';

/** QR width in px: 35 mm on paper needs far more than the 200 px of the on-screen code. */
export const FLYER_QR_WIDTH = 400;

/** The slice of pdfmake the export uses; keeps the lazily imported library swappable in specs. */
export interface PdfMakeApi {
  addFonts(fonts: TFontDictionary): void;
  createPdf(doc: TDocumentDefinitions): { getBlob(): Promise<Blob> };
}

const ILLEGAL_FILE_CHARS = new Set('\\/:*?"<>|');
/** Device names Windows refuses as a file name, with or without an extension. */
const RESERVED_FILE_NAME = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;
/** Longest base name kept (the OS limit is 255; leave room for `.pdf` and browser suffixes). */
export const MAX_FILE_BASE_CHARS = 100;

/**
 * `courseId` as a safe download name: trimmed, `\ / : * ? " < > |` and control chars → `_`,
 * trailing dots / spaces dropped, a Windows device name prefixed with `_`, capped in length.
 */
export function flyerFileName(course: Pick<Course, 'pkid' | 'courseId'>): string {
  const cleaned = [...course.courseId.trim()]
    .map((ch) => {
      const code = ch.charCodeAt(0);
      return ILLEGAL_FILE_CHARS.has(ch) || code < 0x20 || code === 0x7f ? '_' : ch;
    })
    .slice(0, MAX_FILE_BASE_CHARS)
    .join('')
    .replace(/[. ]+$/, '');
  const safe = RESERVED_FILE_NAME.test(cleaned) ? `_${cleaned}` : cleaned;
  return `${safe || `course-${course.pkid}`}.pdf`;
}

/** Hands `blob` to the browser as a file download. */
export function saveBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/**
 * Exports the loaded course as a customer-facing PDF flyer. pdfmake and the CJK font are loaded
 * on the first click, so none of it is in the main bundle. Failures surface as `PdfExportError`;
 * nothing is downloaded unless every stage succeeded.
 */
@Injectable({ providedIn: 'root' })
export class CoursePdfService {
  // Seams for the heavy / browser-bound steps, replaced by specs.
  loadLibrary: () => Promise<PdfMakeApi> = async () => {
    const mod = await import('pdfmake/build/pdfmake');
    return ((mod as { default?: unknown }).default ?? mod) as unknown as PdfMakeApi;
  };
  loadFont: () => Promise<Uint8Array> = loadFlyerFont;
  renderQr: (url: string) => Promise<string> = (url) =>
    toDataURL(url, { ...QR_OPTIONS, width: FLYER_QR_WIDTH });
  saveBlob: (blob: Blob, fileName: string) => void = saveBlob;

  async download(course: Course): Promise<void> {
    try {
      const library = await this.run('chunk', () => this.loadLibrary());
      const font = await this.run('font', () => this.loadFont());
      const qr = await this.run('qr', () => this.renderQr(courseShowUrl(course)));
      await this.run('render', async () => {
        library.addFonts({
          [FLYER_FONT]: { normal: font, bold: font, italics: font, bolditalics: font },
        });
        const blob = await library.createPdf(buildCourseFlyer(course, qr)).getBlob();
        this.saveBlob(blob, flyerFileName(course));
      });
    } catch (err) {
      const error = err instanceof PdfExportError ? err : new PdfExportError('render', toError(err));
      // Never the course payload: only identifiers and the failure itself.
      console.error('Course PDF export failed', {
        code: error.code,
        stage: error.stage,
        courseId: course.courseId,
        fontUrl: error.details.fontUrl,
        status: error.details.status,
        cause: error.cause,
      });
      throw error;
    }
  }

  /** Runs one pipeline step, tagging any failure (even a non-Error throw) with its stage. */
  private async run<T>(stage: PdfExportStage, step: () => Promise<T>): Promise<T> {
    try {
      return await step();
    } catch (err) {
      throw err instanceof PdfExportError ? err : new PdfExportError(stage, toError(err));
    }
  }
}
