import { COURSE_DETAIL } from '../testing';
import { CoursePdfService } from './course-pdf.service';
import { loadFlyerFont } from './flyer-font';

/**
 * Unmocked end to end: the real lazily imported pdfmake, the real font asset served from
 * `public/` and the real QR renderer. Only the final browser download is captured.
 */
describe('CoursePdfService (real pdfmake + font)', () => {
  const TIMEOUT_MS = 30_000;

  beforeAll(async () => {
    await loadFlyerFont(); // fetch the multi-MB font once for the whole suite
  }, TIMEOUT_MS);

  async function exportPdf(course = structuredClone(COURSE_DETAIL)) {
    const service = new CoursePdfService();
    let blob!: Blob;
    let fileName = '';
    service.saveBlob = (b, name) => {
      blob = b;
      fileName = name;
    };
    await service.download(course);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    return { fileName, bytes, text: new TextDecoder('latin1').decode(bytes) };
  }

  it(
    'produces a %PDF with the CJK font embedded, named after the course id',
    async () => {
      const { fileName, bytes, text } = await exportPdf();

      expect(fileName).toBe('AZ-900.pdf');
      expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-');
      expect(text).toContain('NotoSans');
      expect(text).toContain('FontFile');
      expect(bytes.length).toBeGreaterThan(5_000);
      expect(bytes.length).toBeLessThan(3_000_000);
    },
    TIMEOUT_MS,
  );

  it(
    'exports twice in a row from the same cached font bytes (pdfmake must not detach them)',
    async () => {
      const first = await exportPdf();
      const second = await exportPdf();

      for (const { bytes, text } of [first, second]) {
        expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-');
        expect(text).toContain('FontFile');
      }
      const font = await loadFlyerFont();
      expect(font.byteLength).toBeGreaterThan(1_000_000);
    },
    TIMEOUT_MS,
  );

  it(
    'spans several pages (with the page footer) when a long text is oversized',
    async () => {
      const outline = Array.from({ length: 400 }, (_, i) => `第 ${i + 1} 章 課程大綱內容`).join('\n');

      const { text } = await exportPdf({ ...structuredClone(COURSE_DETAIL), outline });

      const pages = (text.match(/\/Type \/Page\b/g) ?? []).length;
      expect(pages).toBeGreaterThan(1);
    },
    TIMEOUT_MS,
  );

  it(
    'still exports a course with no optional content',
    async () => {
      const bare = {
        ...structuredClone(COURSE_DETAIL),
        officialTitle: null,
        partner: null,
        hour: 0,
        listPrice: 0,
        learningCredit: 0,
        objective: null,
        outline: null,
        certifications: [],
      };

      const { bytes } = await exportPdf(bare);

      expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-');
    },
    TIMEOUT_MS,
  );
});
