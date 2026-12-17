import { PdfExportError, toError } from './pdf-export-error';

/**
 * Noto Sans TC Regular (SIL OFL, license beside it). A static asset fetched on click, never part
 * of the JS bundle. The file name carries a version so a replaced font is never served stale.
 */
export const FLYER_FONT_URL = 'fonts/NotoSansTC-Regular-v1.otf';

/** TrueType (`00 01 00 00`, `true`) and OpenType/CFF (`OTTO`) signatures. */
const SIGNATURES = [
  [0x00, 0x01, 0x00, 0x00],
  [0x74, 0x72, 0x75, 0x65],
  [0x4f, 0x54, 0x54, 0x4f],
];

/** True when `bytes` starts with a TTF / OTF signature (an HTML error page does not). */
export function isFontFile(bytes: Uint8Array): boolean {
  return SIGNATURES.some((sig) => sig.every((b, i) => bytes[i] === b));
}

async function fetchFont(): Promise<Uint8Array> {
  let response: Response;
  try {
    response = await fetch(FLYER_FONT_URL);
  } catch (err) {
    throw new PdfExportError('font', toError(err), { fontUrl: FLYER_FONT_URL });
  }
  const details = { fontUrl: FLYER_FONT_URL, status: response.status };
  if (!response.ok) {
    throw new PdfExportError('font', new Error(`font request failed (${response.status})`), details);
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  // A SPA fallback answers a missing /fonts/... with index.html and a 200: catch it here as
  // PDF_FONT instead of letting pdfmake fail deep inside the render.
  if (!isFontFile(bytes)) {
    throw new PdfExportError('font', new Error('response is not a TTF/OTF font file'), details);
  }
  return bytes;
}

let cached: Promise<Uint8Array> | null = null;

/**
 * Loads the flyer font once and shares the in-flight promise. Only a success stays cached: a
 * failure clears the cache (only if it is still this attempt's promise, so a late rejection can
 * never wipe a newer success) and the next click retries.
 */
export function loadFlyerFont(): Promise<Uint8Array> {
  if (cached) return cached;
  const attempt: Promise<Uint8Array> = fetchFont().catch((err: unknown) => {
    if (cached === attempt) cached = null;
    throw err;
  });
  cached = attempt;
  return attempt;
}

/** Test hook: forget the cached font. */
export function resetFlyerFontCache(): void {
  cached = null;
}
