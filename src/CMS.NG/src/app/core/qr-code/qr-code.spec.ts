import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { providePrimeNG } from 'primeng/config';
import { toDataURL } from 'qrcode';

import { QR_OPTIONS, QrCode, renderQrPng } from './qr-code';
import { clickDownload, loadImage, waitFor } from './testing';

describe('QrCode', () => {
  const URL_A = 'https://www.uuu.com.tw/Course/Show/100/AZ-900';
  let fixture: ComponentFixture<QrCode>;

  async function create(value = URL_A, caption = 'AZ-900', fileName = 'AZ-900-qrcode') {
    fixture = TestBed.createComponent(QrCode);
    fixture.componentRef.setInput('value', value);
    fixture.componentRef.setInput('caption', caption);
    fixture.componentRef.setInput('fileName', fileName);
    fixture.detectChanges();
    await waitFor(() => fixture.componentInstance.dataUrl());
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [QrCode],
      providers: [provideNoopAnimations(), providePrimeNG()],
    }).compileComponents();
  });

  it('renders an image that encodes exactly the given value', async () => {
    const el = await create();

    const src = el.querySelector<HTMLImageElement>('[data-testid=qrImage]')!.getAttribute('src');
    expect(src).toBe(await toDataURL(URL_A, QR_OPTIONS));
    expect(src).not.toBe(await toDataURL(URL_A + 'x', QR_OPTIONS));
  });

  it('shows the caption as the title and the value as a new-tab link', async () => {
    const el = await create();

    expect(el.querySelector('[data-testid=qrTitle]')?.textContent?.trim()).toBe('AZ-900');
    const link = el.querySelector<HTMLAnchorElement>('[data-testid=qrUrl]')!;
    expect(link.getAttribute('href')).toBe(URL_A);
    expect(link.textContent?.trim()).toBe(URL_A);
    expect(link.target).toBe('_blank');
  });

  it('re-renders when the value changes', async () => {
    await create();
    fixture.componentRef.setInput('value', 'https://example.com/other');
    fixture.detectChanges();

    const expected = await toDataURL('https://example.com/other', QR_OPTIONS);
    await waitFor(() => fixture.componentInstance.dataUrl() === expected);
    expect(fixture.componentInstance.dataUrl()).toBe(expected);
  });

  it('downloads a PNG named after fileName, with room for the caption below the code', async () => {
    const el = await create();
    const { href, download } = await clickDownload(
      el.querySelector<HTMLButtonElement>('[data-testid=qrDownload] button')!,
    );

    expect(download).toBe('AZ-900-qrcode.png');
    expect(href).toMatch(/^data:image\/png;base64,/);
    const img = await loadImage(href);
    expect(img.naturalWidth).toBe(QR_OPTIONS.width!);
    expect(img.naturalHeight).toBeGreaterThan(QR_OPTIONS.width!);
  });

  it('renderQrPng draws the QR code itself at the top of the image', async () => {
    const png = await loadImage(await renderQrPng(URL_A, 'AZ-900'));
    const qr = await loadImage(await toDataURL(URL_A, QR_OPTIONS));

    const pixels = (img: HTMLImageElement) => {
      const c = document.createElement('canvas');
      c.width = qr.naturalWidth;
      c.height = qr.naturalHeight;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      return ctx.getImageData(0, 0, c.width, c.height).data;
    };
    expect(pixels(png)).toEqual(pixels(qr));
  });
});
