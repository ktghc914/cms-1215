import { Course, courseShowUrl } from '../course.model';
import { COURSE_DETAIL } from '../testing';
import { FLYER_FONT, FLYER_LAYOUT, buildCourseFlyer } from './course-flyer';

const QR = 'data:image/png;base64,QRDATA';
const TODAY = new Date(2026, 11, 17);

/** Every field the flyer must not leak carries a recognisable sentinel. */
const SENTINEL_PKID = 987654;
const SENTINEL_COURSE_ID = 'CID-SENTINEL';
const FULL: Course = {
  ...COURSE_DETAIL,
  pkid: SENTINEL_PKID,
  courseId: SENTINEL_COURSE_ID,
  prodCourseId: 'PROD-SENTINEL',
  friendlyUrl: 'friendly-sentinel',
  displayOrder: 424242,
  partnerPkid: 535353,
  courseGroupPkid: 646464,
  publishStatusPkid: 757575,
  scheduleOn: '1999-01-01',
  scheduleOff: '2098-12-31',
  canRepeat: true,
  faqCount: 8111,
  relatedLinkCount: 8222,
  hotCourseCount: 8333,
  inUseCount: 8444,
  courseGroup: { pkid: 646464, description: 'GROUP-SENTINEL' },
  publishStatus: { pkid: 757575, description: 'STATUS-SENTINEL' },
  title: 'Azure 基礎',
  officialTitle: 'Microsoft Azure Fundamentals',
  partner: { pkid: 535353, name: 'Microsoft' },
  hour: 7,
  listPrice: 9000,
  learningCredit: 1.5,
  objective: '了解雲端概念',
  target: '初學者',
  prerequisites: '無',
  material: '電子講義',
  outline: '第一章\r\n第二章',
  towardCertOrExam: 'AZ-900',
  note: 'NOTE-SENTINEL',
  otherInfo: 'OTHER-SENTINEL',
  certifications: [
    { pkid: 1, title: '證照甲' },
    { pkid: 2, title: '證照乙' },
  ],
  jobCategories: [{ pkid: 3, description: 'JOB-SENTINEL' }],
};

const EMPTY: Course = {
  ...FULL,
  officialTitle: null,
  partner: null,
  hour: 0,
  listPrice: 0,
  learningCredit: 0,
  objective: null,
  target: '',
  prerequisites: '   ',
  material: null,
  outline: null,
  towardCertOrExam: null,
  certifications: [],
};

interface Node {
  [key: string]: unknown;
}

/** Every plain-string text leaf under `node`, in document order. */
function texts(node: unknown): string[] {
  if (typeof node === 'string') return [node];
  if (Array.isArray(node)) return node.flatMap(texts);
  if (node && typeof node === 'object') {
    const n = node as Node;
    return ['text', 'stack', 'columns', 'ul', 'table', 'body'].flatMap((k) =>
      n[k] === undefined ? [] : texts(n[k]),
    );
  }
  return [];
}

/** Every object node (depth first) so a spec can inspect styling properties. */
function allNodes(node: unknown): Node[] {
  if (Array.isArray(node)) return node.flatMap(allNodes);
  if (node && typeof node === 'object') {
    const n = node as Node;
    return [n, ...Object.values(n).flatMap(allNodes)];
  }
  return [];
}

/** Lines of the printed URL (nodes styled 'url'). */
const urlLines = (doc: { content: unknown }) =>
  allNodes(doc.content)
    .filter((n) => n['style'] === 'url')
    .map((n) => n['text'] as string);

const build = (c: Course, qr = QR) => buildCourseFlyer(c, qr, TODAY);
const flat = (c: Course) => texts(build(c).content).join('\n');
const footer = (c: Course, page: number, pages: number) =>
  texts((build(c).footer as (p: number, n: number) => unknown)(page, pages)).join(' ');

describe('buildCourseFlyer', () => {
  it('lays out a plain A4 page with the CJK font as default and the course title as PDF title', () => {
    const doc = build(FULL);

    expect(doc.pageSize).toBe('A4');
    expect(doc.info?.title).toBe('Azure 基礎');
    expect(doc.defaultStyle).toEqual(jasmine.objectContaining({ font: FLYER_FONT }));
    const margin = (FLYER_LAYOUT.MARGIN_MM * 72) / 25.4;
    expect(doc.pageMargins).toEqual([margin, margin, margin, margin]);
  });

  it('renders title, official title, vendor, facts and the QR image', () => {
    const doc = build(FULL);
    const text = flat(FULL);

    expect(text).toContain('Azure 基礎');
    expect(text).toContain('Microsoft Azure Fundamentals');
    expect(text).toContain('Microsoft');
    expect(text).toContain('7 小時');
    expect(text).toContain('NT$ 9,000');
    expect(text).toContain('1.5');
    for (const label of ['時數', '定價', '點數']) expect(text).toContain(label);
    const image = allNodes(doc.content).find((n) => n['image'] === QR);
    expect(image?.['width']).toBeCloseTo((FLYER_LAYOUT.QR_MM * 72) / 25.4, 5);
  });

  it('prints the same URL the QR encodes, as readable text under it', () => {
    const lines = urlLines(build(FULL));

    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join('')).toBe(courseShowUrl(FULL));
  });

  it('wraps a long URL only after a slash', () => {
    const long: Course = { ...FULL, courseId: 'A-LONG-COURSE-ID-0123' };
    const lines = urlLines(build(long));

    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join('')).toBe(courseShowUrl(long));
    for (const l of lines.slice(0, -1)) expect(l.endsWith('/')).toBeTrue();
  });

  it('cuts a single segment longer than a line (long CJK id) so no line overflows the QR column', () => {
    const cjk: Course = { ...FULL, courseId: '雲端基礎與資安入門實務班'.repeat(3) };
    const lines = urlLines(build(cjk));

    expect(lines.join('')).toBe(courseShowUrl(cjk));
    for (const l of lines) expect(l.length).toBeLessThanOrEqual(FLYER_LAYOUT.URL_LINE_CHARS);
    // never cut inside a %XX escape
    for (const l of lines) expect(l).not.toMatch(/%[0-9A-F]?$/i);
  });

  it('normalises the title like every other text (trimmed, CRLF folded)', () => {
    const doc = build({ ...FULL, title: '  Azure 基礎\r\n  ' });

    expect(texts(doc.content)).toContain('Azure 基礎');
    expect(doc.info?.title).toBe('Azure 基礎');
  });

  it('formats prices with grouping and credits with exactly one decimal', () => {
    const text = flat({ ...FULL, listPrice: 1234567, learningCredit: 2 });

    expect(text).toContain('NT$ 1,234,567');
    expect(text).toContain('2.0');
  });

  it('renders the six long-text sections in LONG_TEXT_FIELDS order with the detail-page labels', () => {
    const text = flat(FULL);
    const labels = ['課程目標', '適合對象', '先備知識', '教材', '課程大綱', '對應認證／考試'];

    const positions = labels.map((l) => text.indexOf(l));
    expect(positions.every((p) => p >= 0)).toBeTrue();
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    expect(text).toContain('了解雲端概念');
    expect(text).toContain('AZ-900');
  });

  it('lists certifications as bullets under 對應認證', () => {
    const doc = build(FULL);
    const ul = allNodes(doc.content).find((n) => Array.isArray(n['ul']));

    expect(ul?.['ul']).toEqual(['證照甲', '證照乙']);
    expect(texts(doc.content)).toContain('對應認證');
  });

  it('omits empty long-text fields, official title, vendor, zero facts and certifications', () => {
    const doc = build(EMPTY);
    const text = flat(EMPTY);

    for (const label of ['課程目標', '適合對象', '先備知識', '教材', '課程大綱', '對應認證／考試']) {
      expect(text).not.toContain(label);
    }
    expect(text).not.toContain('Microsoft');
    expect(text).not.toContain('—');
    expect(text).not.toContain('NT$');
    expect(text).not.toContain('時數');
    expect(text).not.toContain('定價');
    expect(text).not.toContain('點數');
    expect(allNodes(doc.content).some((n) => Array.isArray(n['ul']))).toBeFalse();
    expect(text).toContain('Azure 基礎');
    expect(allNodes(doc.content).some((n) => n['image'] === QR)).toBeTrue();
  });

  it('drops only the facts cells whose value is zero', () => {
    const text = flat({ ...FULL, hour: 0, learningCredit: 0 });

    expect(text).toContain('定價');
    expect(text).toContain('NT$ 9,000');
    expect(text).not.toContain('時數');
    expect(text).not.toContain('點數');
  });

  it('exports a course whose partner is null', () => {
    const text = flat({ ...FULL, partner: null });

    expect(text).toContain('Azure 基礎');
    expect(texts(build({ ...FULL, partner: null }).content)).not.toContain('Microsoft');
  });

  it('never leaks internal fields (checked with sentinel values)', () => {
    const doc = build(FULL);
    const printedUrl = new Set(urlLines(doc));
    // The printed URL is the only permitted carrier of pkid and courseId.
    const rest = texts(doc.content)
      .filter((t) => !printedUrl.has(t))
      .join('\n');
    const everything = JSON.stringify({ ...doc, content: undefined, footer: undefined });
    const body = `${rest}\n${everything}`;

    for (const leaked of [
      String(SENTINEL_PKID),
      SENTINEL_COURSE_ID,
      'PROD-SENTINEL',
      'friendly-sentinel',
      'NOTE-SENTINEL',
      'OTHER-SENTINEL',
      'GROUP-SENTINEL',
      'STATUS-SENTINEL',
      'JOB-SENTINEL',
      '8111',
      '8222',
      '8333',
      '8444',
      '424242',
      '1999-01-01',
      '2098-12-31',
    ]) {
      expect(body).withContext(leaked).not.toContain(leaked);
    }
    expect([...printedUrl].join('')).toContain(String(SENTINEL_PKID));
  });

  it('keeps newlines inside long text and normalises \\r\\n and \\r', () => {
    const doc = build({ ...FULL, outline: 'A\r\nB\rC\nD' });

    expect(texts(doc.content)).toContain('A\nB\nC\nD');
  });

  it('trims long text and keeps it as plain text, never HTML', () => {
    const doc = build({ ...FULL, objective: '  <b>粗體</b>\n第二行  ' });

    expect(texts(doc.content)).toContain('<b>粗體</b>\n第二行');
  });

  it('uses the Regular font only: no node sets bold', () => {
    const doc = build(FULL);

    expect(allNodes(doc).some((n) => 'bold' in n)).toBeFalse();
    const footerNodes = allNodes((doc.footer as (p: number, n: number) => unknown)(2, 3));
    expect(footerNodes.some((n) => 'bold' in n)).toBeFalse();
  });

  describe('footer', () => {
    it('shows only the creation date on a single page', () => {
      const text = footer(FULL, 1, 1);

      expect(text).toContain('產出日期 2026-12-17');
      expect(text).not.toContain('第');
      expect(text).not.toContain('共');
    });

    it('adds 第 n 頁 / 共 N 頁 when there are several pages', () => {
      const text = footer(FULL, 2, 3);

      expect(text).toContain('產出日期 2026-12-17');
      expect(text).toContain('第 2 頁 / 共 3 頁');
    });

    it('builds the date from local components, never toISOString', () => {
      const lateEvening = new Date(2026, 0, 31, 23, 30);
      const doc = buildCourseFlyer(FULL, QR, lateEvening);

      const text = texts((doc.footer as (p: number, n: number) => unknown)(1, 1)).join(' ');
      expect(text).toContain('2026-01-31');
    });
  });

  describe('heading keep-with-next', () => {
    const heading = { headlineLevel: 1 } as never;
    const line = {} as never;

    it('marks section headings so the page-break rule can find them', () => {
      const headings = allNodes(build(FULL).content).filter((n) => n['headlineLevel'] === 1);

      expect(headings.length).toBe(7); // six long-text sections + 對應認證
    });

    /** NodeQueries stub: `following` nodes are left on this page after the current one. */
    const queries = (following: unknown[]) => ({
      getFollowingNodesOnPage: () => following as never[],
      getNodesOnNextPage: () => [line],
      getPreviousNodesOnPage: () => [],
    });

    it('breaks before a heading that has no body line left on the page', () => {
      const rule = build(FULL).pageBreakBefore!;

      expect(rule(heading, queries([]))).toBeTrue();
      expect(rule(heading, queries([line]))).toBeTrue(); // only the rule under it
    });

    it('keeps a heading that is followed by its rule and a body line', () => {
      const rule = build(FULL).pageBreakBefore!;

      expect(rule(heading, queries([line, line]))).toBeFalse();
    });

    it('never breaks before ordinary nodes', () => {
      const rule = build(FULL).pageBreakBefore!;

      expect(rule(line, queries([]))).toBeFalse();
    });
  });

  it('does not truncate an oversized outline', () => {
    const outline = Array.from({ length: 400 }, (_, i) => `第 ${i + 1} 章 課程大綱內容`).join('\n');
    const doc = build({ ...FULL, outline });

    expect(texts(doc.content)).toContain(outline);
  });
});
