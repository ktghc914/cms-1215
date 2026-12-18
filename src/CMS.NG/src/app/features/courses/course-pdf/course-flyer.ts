import { formatNumber } from '@angular/common';
import type { Content, TDocumentDefinitions } from 'pdfmake/interfaces';

import { toIsoDate } from '../../../core/date.util';
import { Course, LONG_TEXT_FIELDS, courseShowUrl } from '../course.model';

/** Font family name registered with pdfmake (the one full Regular file, mapped to every weight). */
export const FLYER_FONT = 'NotoSansTC';

const MM = 72 / 25.4;

/** Every tunable of the flyer in one place, so the first real PDF can be adjusted here only. */
export const FLYER_LAYOUT = {
  ACCENT: '#1F4E79',
  MUTED: '#666666',
  MARGIN_MM: 15,
  QR_MM: 35,
  /** Soft-wrap the printed URL after a `/` once a line would pass this many characters. */
  URL_LINE_CHARS: 24,
  TITLE_PT: 22,
  OFFICIAL_TITLE_PT: 12,
  VENDOR_PT: 11,
  URL_PT: 7,
  FACT_LABEL_PT: 9,
  FACT_VALUE_PT: 16,
  HEADING_PT: 13,
  BODY_PT: 10.5,
  FOOTER_PT: 8,
  LINE_HEIGHT: 1.4,
  SECTION_GAP_PT: 10,
  RULE_PT: 0.5,
} as const;

/** Long-text fields printed on the flyer; 備註 and 其他資訊 may hold internal remarks and stay out. */
const FLYER_TEXT_KEYS: ReadonlySet<string> = new Set([
  'objective',
  'target',
  'prerequisites',
  'material',
  'outline',
  'towardCertOrExam',
]);

const L = FLYER_LAYOUT;
const margin = L.MARGIN_MM * MM;
const qrSize = L.QR_MM * MM;
const contentWidth = 595.28 - 2 * margin;

/** Hard-splits a segment longer than one line, never inside a `%XX` escape. */
function splitLong(part: string, max: number): string[] {
  const pieces: string[] = [];
  let rest = part;
  while (rest.length > max) {
    let cut = max;
    if (rest[cut - 1] === '%') cut -= 1;
    else if (rest[cut - 2] === '%') cut -= 2;
    pieces.push(rest.slice(0, cut));
    rest = rest.slice(cut);
  }
  if (rest) pieces.push(rest);
  return pieces;
}

/**
 * Splits `url` into lines that break right after a `/` (the font has no zero-width space). Only a
 * single segment longer than a whole line (a long percent-encoded CJK id) is cut mid-segment, so
 * it cannot overflow the 35 mm QR column.
 */
function wrapUrl(url: string): string[] {
  const lines: string[] = [];
  let current = '';
  const parts = (url.match(/[^/]*\/|[^/]+$/g) ?? []).flatMap((p) => splitLong(p, L.URL_LINE_CHARS));
  for (const part of parts) {
    if (current && current.length + part.length > L.URL_LINE_CHARS) {
      lines.push(current);
      current = '';
    }
    current += part;
  }
  if (current) lines.push(current);
  return lines;
}

const plain = (value: string | null | undefined): string =>
  (value ?? '').replace(/\r\n?/g, '\n').trim();

function header(c: Course, qrDataUrl: string): Content {
  const left: Content[] = [{ text: plain(c.title), fontSize: L.TITLE_PT, color: L.ACCENT }];
  const official = plain(c.officialTitle);
  if (official) {
    left.push({ text: official, fontSize: L.OFFICIAL_TITLE_PT, color: L.MUTED, margin: [0, 4, 0, 0] });
  }
  const vendor = plain(c.partner?.name);
  if (vendor) left.push({ text: vendor, fontSize: L.VENDOR_PT, margin: [0, 4, 0, 0] });

  return {
    columns: [
      { width: '*', stack: left },
      {
        width: qrSize,
        stack: [
          { image: qrDataUrl, width: qrSize },
          ...wrapUrl(courseShowUrl(c)).map((line) => ({
            text: line,
            style: 'url',
            fontSize: L.URL_PT,
            color: L.MUTED,
          })),
        ],
      },
    ],
    columnGap: 12,
    margin: [0, 0, 0, L.SECTION_GAP_PT],
  };
}

/** Hours / price / credit strip; a zero value is left out, and so is the strip when all are zero. */
function facts(c: Course): Content | null {
  const cells = [
    { label: '時數', value: c.hour > 0 ? `${c.hour} 小時` : null },
    { label: '定價', value: c.listPrice > 0 ? `NT$ ${formatNumber(c.listPrice, 'en-US', '1.0-0')}` : null },
    { label: '點數', value: c.learningCredit > 0 ? formatNumber(c.learningCredit, 'en-US', '1.1-1') : null },
  ].filter((x): x is { label: string; value: string } => x.value !== null);
  if (cells.length === 0) return null;

  return {
    table: {
      widths: cells.map(() => '*'),
      body: [
        cells.map((x) => ({
          stack: [
            { text: x.label, fontSize: L.FACT_LABEL_PT, color: L.MUTED },
            { text: x.value, fontSize: L.FACT_VALUE_PT },
          ],
        })),
      ],
    },
    layout: {
      hLineWidth: () => L.RULE_PT,
      vLineWidth: () => 0,
      hLineColor: () => L.MUTED,
      paddingTop: () => 6,
      paddingBottom: () => 6,
    },
    margin: [0, 0, 0, L.SECTION_GAP_PT],
  };
}

/** Accent heading with a rule under it, followed by `body`. */
function section(label: string, body: Content): Content[] {
  return [
    { text: label, fontSize: L.HEADING_PT, color: L.ACCENT, headlineLevel: 1, margin: [0, 0, 0, 2] },
    {
      canvas: [
        {
          type: 'line',
          x1: 0,
          y1: 0,
          x2: contentWidth,
          y2: 0,
          lineWidth: L.RULE_PT,
          lineColor: L.ACCENT,
        },
      ],
      margin: [0, 0, 0, 4],
    },
    body,
  ];
}

function sections(c: Course): Content[] {
  const out: Content[] = [];
  for (const f of LONG_TEXT_FIELDS) {
    if (!FLYER_TEXT_KEYS.has(f.key)) continue;
    const text = plain(c[f.key]);
    if (!text) continue;
    out.push(
      ...section(f.label, { text, fontSize: L.BODY_PT, margin: [0, 0, 0, L.SECTION_GAP_PT] }),
    );
  }
  const certs = (c.certifications ?? []).map((x) => plain(x.title)).filter(Boolean);
  if (certs.length > 0) {
    out.push(...section('對應認證', { ul: certs, fontSize: L.BODY_PT, margin: [0, 0, 0, L.SECTION_GAP_PT] }));
  }
  return out;
}

/**
 * The flyer as a pdfmake document definition: a pure function of the loaded course, a QR data URL
 * and today's date, so it is testable without a browser. Internal fields are never read here.
 */
export function buildCourseFlyer(
  course: Course,
  qrDataUrl: string,
  today: Date = new Date(),
): TDocumentDefinitions {
  const created = toIsoDate(today) ?? '';
  const factsStrip = facts(course);

  return {
    pageSize: 'A4',
    pageMargins: [margin, margin, margin, margin],
    info: { title: plain(course.title) },
    defaultStyle: { font: FLYER_FONT, fontSize: L.BODY_PT, lineHeight: L.LINE_HEIGHT },
    styles: { url: { lineHeight: 1.2 } },
    content: [header(course, qrDataUrl), ...(factsStrip ? [factsStrip] : []), ...sections(course)],
    footer: (currentPage: number, pageCount: number): Content => ({
      columns: [
        { text: `產出日期 ${created}`, alignment: 'left' },
        { text: pageCount > 1 ? `第 ${currentPage} 頁 / 共 ${pageCount} 頁` : '', alignment: 'right' },
      ],
      margin: [margin, 12, margin, 0],
      fontSize: L.FOOTER_PT,
      color: L.MUTED,
    }),
    // Keep-with-next: never leave a heading as the last thing on a page. Its rule is one node, so
    // at least one body line must also be on this page.
    pageBreakBefore: (current, queries) =>
      current.headlineLevel === 1 && queries.getFollowingNodesOnPage().length < 2,
  };
}
