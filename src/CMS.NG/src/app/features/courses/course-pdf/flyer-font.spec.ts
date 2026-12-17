import { PdfExportError } from './pdf-export-error';
import {
  FLYER_FONT_URL,
  isCompleteFont,
  isFontFile,
  loadFlyerFont,
  resetFlyerFontCache,
} from './flyer-font';

/** An OpenType header with no tables: the smallest file that is complete. */
const OTF = new Uint8Array([0x4f, 0x54, 0x54, 0x4f, 0, 0, 0, 0, 0, 0, 0, 0]);

/** An OpenType file with one table of `tableLength` bytes, of which only `present` are in the file. */
function sfnt(tableLength: number, present: number): Uint8Array {
  const bytes = new Uint8Array(28 + present);
  const view = new DataView(bytes.buffer);
  bytes.set([0x4f, 0x54, 0x54, 0x4f]); // OTTO
  view.setUint16(4, 1); // one table
  view.setUint32(12 + 8, 28); // table offset
  view.setUint32(12 + 12, tableLength); // table length
  return bytes;
}
const html = () => new TextEncoder().encode('<!doctype html><html></html>');

const reply = (body: Uint8Array, init: ResponseInit = { status: 200 }) =>
  Promise.resolve(new Response(body as BodyInit, init));

describe('flyer font loader', () => {
  let fetchSpy: jasmine.Spy;

  beforeEach(() => {
    resetFlyerFontCache();
    fetchSpy = spyOn(globalThis, 'fetch');
  });
  afterAll(() => resetFlyerFontCache());

  async function failure(): Promise<PdfExportError> {
    try {
      await loadFlyerFont();
    } catch (err) {
      return err as PdfExportError;
    }
    throw new Error('expected loadFlyerFont to reject');
  }

  it('fetches the versioned font asset and returns its bytes', async () => {
    fetchSpy.and.callFake(() => reply(OTF));

    const bytes = await loadFlyerFont();

    expect(fetchSpy).toHaveBeenCalledOnceWith(FLYER_FONT_URL);
    expect(FLYER_FONT_URL).toMatch(/-v\d+\.otf$/);
    expect(Array.from(bytes)).toEqual(Array.from(OTF));
  });

  it('shares one in-flight request and caches a successful load', async () => {
    fetchSpy.and.callFake(() => reply(OTF));

    const [a, b] = await Promise.all([loadFlyerFont(), loadFlyerFont()]);
    const c = await loadFlyerFont();

    expect(a).toBe(b);
    expect(c).toBe(a);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('accepts TrueType signatures as well as OpenType/CFF', () => {
    expect(isFontFile(new Uint8Array([0, 1, 0, 0, 9]))).toBeTrue();
    expect(isFontFile(new Uint8Array([0x74, 0x72, 0x75, 0x65]))).toBeTrue();
    expect(isFontFile(OTF)).toBeTrue();
    expect(isFontFile(html())).toBeFalse();
    expect(isFontFile(new Uint8Array())).toBeFalse();
  });

  it('recognises a complete font and rejects a cut-off download', () => {
    expect(isCompleteFont(OTF)).toBeTrue();
    expect(isCompleteFont(sfnt(10, 10))).toBeTrue();
    expect(isCompleteFont(sfnt(10, 9))).toBeFalse(); // last table cut short
    expect(isCompleteFont(sfnt(10, 0))).toBeFalse(); // directory present, table data missing
    expect(isCompleteFont(new Uint8Array([0x4f, 0x54, 0x54, 0x4f, 0, 5]))).toBeFalse(); // header cut short
    expect(isCompleteFont(new Uint8Array())).toBeFalse();
  });

  it('maps a truncated font (valid signature, missing tables) to PDF_FONT, not PDF_RENDER', async () => {
    fetchSpy.and.callFake(() => reply(sfnt(1000, 10)));

    const err = await failure();

    expect(err.code).toBe('PDF_FONT');
    expect(err.stage).toBe('font');
    expect(err.cause.message).toContain('truncated');
    expect(err.details).toEqual({ fontUrl: FLYER_FONT_URL, status: 200 });
  });

  it('maps an HTML 200 (SPA fallback for a missing font) to PDF_FONT', async () => {
    fetchSpy.and.callFake(() => reply(html(), { status: 200 }));

    const err = await failure();

    expect(err).toBeInstanceOf(PdfExportError);
    expect(err.code).toBe('PDF_FONT');
    expect(err.stage).toBe('font');
    expect(err.details).toEqual({ fontUrl: FLYER_FONT_URL, status: 200 });
  });

  it('maps a non-OK status to PDF_FONT with the status recorded', async () => {
    fetchSpy.and.callFake(() => reply(OTF, { status: 404 }));

    const err = await failure();

    expect(err.code).toBe('PDF_FONT');
    expect(err.details.status).toBe(404);
  });

  it('maps a network failure to PDF_FONT and normalises non-Error throws', async () => {
    fetchSpy.and.callFake(() => Promise.reject('offline'));

    const err = await failure();

    expect(err.code).toBe('PDF_FONT');
    expect(err.cause.message).toBe('offline');
  });

  it('does not cache a failure: the next call retries and can succeed', async () => {
    fetchSpy.and.returnValues(reply(OTF, { status: 500 }), reply(OTF));

    expect((await failure()).code).toBe('PDF_FONT');
    const bytes = await loadFlyerFont();

    expect(Array.from(bytes)).toEqual(Array.from(OTF));
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it('a late rejection of an older attempt cannot wipe a newer success', async () => {
    let rejectFirst!: (reason: unknown) => void;
    fetchSpy.and.returnValues(
      new Promise<Response>((_, reject) => (rejectFirst = reject)),
      reply(OTF),
    );

    const first = loadFlyerFont().catch((e: unknown) => e);
    resetFlyerFontCache(); // a newer attempt takes over the cache
    const second = await loadFlyerFont();
    rejectFirst(new Error('late'));
    expect(await first).toBeInstanceOf(PdfExportError);

    const third = await loadFlyerFont();
    expect(third).toBe(second);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });
});
