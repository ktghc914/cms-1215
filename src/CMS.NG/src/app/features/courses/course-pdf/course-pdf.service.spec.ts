import { TestBed } from '@angular/core/testing';

import { loadImage } from '../../../core/qr-code/testing';
import { courseShowUrl } from '../course.model';
import { COURSE_DETAIL } from '../testing';
import { FLYER_FONT } from './course-flyer';
import {
  CoursePdfService,
  FLYER_QR_WIDTH,
  MAX_FILE_BASE_CHARS,
  PdfMakeApi,
  flyerFileName,
} from './course-pdf.service';
import { PdfExportError } from './pdf-export-error';

const FONT = new Uint8Array([0x4f, 0x54, 0x54, 0x4f]);
const QR = 'data:image/png;base64,QR';
const BLOB = new Blob(['%PDF-fake'], { type: 'application/pdf' });

describe('CoursePdfService', () => {
  let service: CoursePdfService;
  let library: jasmine.SpyObj<PdfMakeApi>;
  let created: { getBlob: jasmine.Spy };
  let saved: jasmine.Spy;
  let logged: jasmine.Spy;

  beforeEach(() => {
    service = TestBed.inject(CoursePdfService);
    created = { getBlob: jasmine.createSpy('getBlob').and.resolveTo(BLOB) };
    library = jasmine.createSpyObj<PdfMakeApi>('pdfmake', ['addFonts', 'createPdf']);
    library.createPdf.and.returnValue(created);
    service.loadLibrary = () => Promise.resolve(library);
    service.loadFont = () => Promise.resolve(FONT);
    service.renderQr = jasmine.createSpy('renderQr').and.resolveTo(QR);
    saved = jasmine.createSpy('saveBlob');
    service.saveBlob = saved;
    logged = spyOn(console, 'error');
  });

  async function failure(): Promise<PdfExportError> {
    try {
      await service.download(structuredClone(COURSE_DETAIL));
    } catch (err) {
      return err as PdfExportError;
    }
    throw new Error('expected download to reject');
  }

  it('builds the flyer with the font and QR, then saves it under the course id', async () => {
    const course = structuredClone(COURSE_DETAIL);

    await service.download(course);

    expect(library.addFonts).toHaveBeenCalledOnceWith({
      [FLYER_FONT]: { normal: FONT, bold: FONT, italics: FONT, bolditalics: FONT },
    });
    const doc = library.createPdf.calls.mostRecent().args[0];
    expect(doc.info?.title).toBe('Azure 基礎');
    expect(JSON.stringify(doc.content)).toContain(QR);
    expect(saved).toHaveBeenCalledOnceWith(BLOB, 'AZ-900.pdf');
    expect(logged).not.toHaveBeenCalled();
  });

  it('encodes the public course URL in the QR, percent-encoding a space and CJK courseId', async () => {
    const course = { ...structuredClone(COURSE_DETAIL), courseId: 'A B 中' };

    await service.download(course);

    const url = (service.renderQr as jasmine.Spy).calls.mostRecent().args[0] as string;
    expect(url).toBe(courseShowUrl(course));
    expect(url).toBe('https://www.uuu.com.tw/Course/Show/100/A%20B%20%E4%B8%AD');
  });

  it('renders the QR wide enough for print (400 px) with the shared options', async () => {
    // A fresh instance still has the real QR renderer (the one under test had it stubbed).
    const png = await new CoursePdfService().renderQr('https://example.com/x');

    expect(FLYER_QR_WIDTH).toBe(400);
    expect((await loadImage(png)).naturalWidth).toBe(FLYER_QR_WIDTH);
  });

  describe('failures map to a stable code and never download', () => {
    it('PDF_CHUNK when the library chunk cannot load', async () => {
      service.loadLibrary = () => Promise.reject(new Error('ChunkLoadError'));

      const err = await failure();

      expect(err).toBeInstanceOf(PdfExportError);
      expect([err.code, err.stage]).toEqual(['PDF_CHUNK', 'chunk']);
      expect(err.cause.message).toBe('ChunkLoadError');
      expect(saved).not.toHaveBeenCalled();
    });

    it('PDF_FONT when the font loader fails, keeping its url and status', async () => {
      service.loadFont = () =>
        Promise.reject(
          new PdfExportError('font', new Error('404'), { fontUrl: 'fonts/x.otf', status: 404 }),
        );

      const err = await failure();

      expect([err.code, err.stage]).toEqual(['PDF_FONT', 'font']);
      expect(err.details).toEqual({ fontUrl: 'fonts/x.otf', status: 404 });
      expect(saved).not.toHaveBeenCalled();
    });

    it('PDF_QR when the QR cannot be rendered', async () => {
      service.renderQr = () => Promise.reject(new Error('qr'));

      expect((await failure()).code).toBe('PDF_QR');
      expect(saved).not.toHaveBeenCalled();
    });

    it('PDF_RENDER when pdfmake throws while building', async () => {
      library.createPdf.and.throwError('bad doc');

      expect((await failure()).code).toBe('PDF_RENDER');
      expect(saved).not.toHaveBeenCalled();
    });

    it('PDF_RENDER when the blob cannot be produced', async () => {
      created.getBlob.and.rejectWith(new Error('layout'));

      expect((await failure()).code).toBe('PDF_RENDER');
      expect(saved).not.toHaveBeenCalled();
    });

    it('PDF_RENDER when handing the file to the browser fails', async () => {
      saved.and.throwError('blocked');

      expect((await failure()).code).toBe('PDF_RENDER');
    });

    it('normalises a non-Error throw to an Error cause', async () => {
      service.renderQr = () => Promise.reject('plain string');

      const err = await failure();

      expect(err.code).toBe('PDF_QR');
      expect(err.cause).toBeInstanceOf(Error);
      expect(err.cause.message).toBe('plain string');
    });

    it('is safe to retry: the next call after a failure succeeds', async () => {
      service.loadLibrary = () => Promise.reject(new Error('flaky'));
      await failure();
      service.loadLibrary = () => Promise.resolve(library);

      await service.download(structuredClone(COURSE_DETAIL));

      expect(saved).toHaveBeenCalledTimes(1);
    });
  });

  describe('console.error log', () => {
    it('records code, stage, courseId, fontUrl, status and cause once', async () => {
      const cause = new Error('404');
      service.loadFont = () =>
        Promise.reject(new PdfExportError('font', cause, { fontUrl: 'fonts/x.otf', status: 404 }));

      await failure();

      expect(logged).toHaveBeenCalledTimes(1);
      const entry = logged.calls.mostRecent().args[1] as Record<string, unknown>;
      expect(entry).toEqual({
        code: 'PDF_FONT',
        stage: 'font',
        courseId: 'AZ-900',
        fontUrl: 'fonts/x.otf',
        status: 404,
        cause,
      });
    });

    it('never logs the course payload', async () => {
      service.renderQr = () => Promise.reject(new Error('qr'));

      await failure();

      const dump = JSON.stringify(logged.calls.allArgs(), (_k, v) =>
        v instanceof Error ? v.message : v,
      );
      for (const secret of ['Azure 基礎', '了解雲端概念', '第一章', 'Microsoft Certified', 'az-900']) {
        expect(dump).not.toContain(secret);
      }
    });
  });
});

describe('flyerFileName', () => {
  const name = (courseId: string, pkid = 5) => flyerFileName({ pkid, courseId });

  it('uses the courseId with a .pdf extension', () => {
    expect(name('CCNA')).toBe('CCNA.pdf');
  });

  it('trims surrounding whitespace', () => {
    expect(name('  AZ-900  ')).toBe('AZ-900.pdf');
  });

  for (const ch of ['\\', '/', ':', '*', '?', '"', '<', '>', '|']) {
    it(`replaces ${ch} with _`, () => {
      expect(name(`a${ch}b`)).toBe('a_b.pdf');
    });
  }

  it('replaces control characters with _', () => {
    expect(name('a\u0000b\u001fc\u007fd\te')).toBe('a_b_c_d_e.pdf');
  });

  it('keeps spaces inside and CJK characters', () => {
    expect(name('課程 A1')).toBe('課程 A1.pdf');
  });

  it('falls back to course-{pkid} when the id is empty or blank', () => {
    expect(name('', 42)).toBe('course-42.pdf');
    expect(name('   ', 7)).toBe('course-7.pdf');
  });

  it('prefixes Windows device names, with or without an extension', () => {
    expect(name('NUL')).toBe('_NUL.pdf');
    expect(name('con')).toBe('_con.pdf');
    expect(name('COM1')).toBe('_COM1.pdf');
    expect(name('lpt9.v2')).toBe('_lpt9.v2.pdf');
    expect(name('CONSOLE')).toBe('CONSOLE.pdf');
    expect(name('COM10')).toBe('COM10.pdf');
  });

  it('drops trailing dots and spaces, which Windows silently removes', () => {
    expect(name('AZ-900..')).toBe('AZ-900.pdf');
    expect(name('AZ-900. . ')).toBe('AZ-900.pdf');
    expect(name('...', 3)).toBe('course-3.pdf');
  });

  it('caps the base name so the file name stays well under the OS limit', () => {
    const result = name('字'.repeat(300));

    expect(result).toBe(`${'字'.repeat(MAX_FILE_BASE_CHARS)}.pdf`);
  });
});
