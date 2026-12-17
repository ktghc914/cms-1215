import { Component, effect, input, signal } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { QRCodeRenderersOptions, toCanvas, toDataURL } from 'qrcode';

/** Shared render options so the on-screen image and the download encode identically. */
export const QR_OPTIONS: QRCodeRenderersOptions = {
  errorCorrectionLevel: 'M',
  margin: 2,
  width: 200,
};

const CAPTION_HEIGHT = 36;
const CAPTION_FONT = '600 16px "Segoe UI", "Microsoft JhengHei", sans-serif';

/** Renders `value` as a QR code with `caption` printed below it, returned as a PNG data URL. */
export async function renderQrPng(value: string, caption: string): Promise<string> {
  const qr = document.createElement('canvas');
  await toCanvas(qr, value, QR_OPTIONS);

  const out = document.createElement('canvas');
  out.width = qr.width;
  out.height = qr.height + CAPTION_HEIGHT;
  const ctx = out.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(qr, 0, 0);
  ctx.fillStyle = '#000000';
  ctx.font = CAPTION_FONT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(caption, out.width / 2, qr.height + CAPTION_HEIGHT / 2, out.width - 16);
  return out.toDataURL('image/png');
}

/** QR code card: caption title, QR image, the encoded URL as a link, and a PNG download. */
@Component({
  selector: 'app-qr-code',
  imports: [ButtonModule],
  templateUrl: './qr-code.html',
  styleUrl: './qr-code.scss',
})
export class QrCode {
  /** Text to encode (a URL). */
  readonly value = input.required<string>();
  /** Shown above the image and printed under the code in the download. */
  readonly caption = input.required<string>();
  /** Download file name without extension. */
  readonly fileName = input('qrcode');

  readonly dataUrl = signal<string | null>(null);
  readonly downloading = signal(false);

  constructor() {
    effect(() => {
      const value = this.value();
      this.dataUrl.set(null);
      void toDataURL(value, QR_OPTIONS).then((url) => {
        // Ignore a stale result if the value changed while rendering.
        if (this.value() === value) this.dataUrl.set(url);
      });
    });
  }

  async download(): Promise<void> {
    this.downloading.set(true);
    try {
      const a = document.createElement('a');
      a.href = await renderQrPng(this.value(), this.caption());
      a.download = `${this.fileName()}.png`;
      a.click();
    } finally {
      this.downloading.set(false);
    }
  }
}
