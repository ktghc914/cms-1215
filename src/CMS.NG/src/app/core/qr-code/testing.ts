/** Test helpers for QR code specs. */

/** Polls until `cond` is truthy (QR rendering is promise-based). */
export async function waitFor<T>(cond: () => T, timeoutMs = 2000): Promise<NonNullable<T>> {
  const start = Date.now();
  for (;;) {
    const v = cond();
    if (v) return v as NonNullable<T>;
    if (Date.now() - start > timeoutMs) throw new Error('waitFor timed out');
    await new Promise((r) => setTimeout(r, 10));
  }
}

/** Loads a data URL as an image and resolves with it (rejects if it isn't a decodable image). */
export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('not an image'));
    img.src = src;
  });
}

/**
 * Clicks `trigger` and resolves with the href / download of the anchor the app clicks to save
 * the file. Anchor clicks are intercepted (no real download) and restored afterwards.
 * Plain TS, not jasmine.spyOn: this file is also compiled by the app build.
 */
export async function clickDownload(
  trigger: HTMLElement,
  timeoutMs = 2000,
): Promise<{ href: string; download: string }> {
  const original = HTMLAnchorElement.prototype.click;
  let captured = null as { href: string; download: string } | null;
  HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
    captured = { href: this.href, download: this.download };
  };
  try {
    trigger.click();
    return await waitFor(() => captured, timeoutMs);
  } finally {
    HTMLAnchorElement.prototype.click = original;
  }
}
