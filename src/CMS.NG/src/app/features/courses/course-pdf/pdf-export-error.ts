/** Stable machine-readable failure codes of the course PDF export (shown in the toast). */
export type PdfExportCode = 'PDF_CHUNK' | 'PDF_FONT' | 'PDF_QR' | 'PDF_RENDER';

/** Export pipeline stage that failed; logged next to the code. */
export type PdfExportStage = 'chunk' | 'font' | 'qr' | 'render';

export const PDF_STAGE_CODE: Record<PdfExportStage, PdfExportCode> = {
  chunk: 'PDF_CHUNK',
  font: 'PDF_FONT',
  qr: 'PDF_QR',
  render: 'PDF_RENDER',
};

/** Extra diagnostics for the log; never the course payload. */
export interface PdfExportDetails {
  fontUrl?: string;
  status?: number;
}

/** Normalizes anything thrown (including non-Error values) to an Error. */
export function toError(value: unknown): Error {
  return value instanceof Error ? value : new Error(String(value));
}

/**
 * What the export throws: a stable `code`, the failing `stage` and the underlying `cause`.
 * The export has no side effects before the final download, so a retry is always safe.
 */
export class PdfExportError extends Error {
  readonly code: PdfExportCode;
  readonly details: PdfExportDetails;

  constructor(
    readonly stage: PdfExportStage,
    override readonly cause: Error,
    details: PdfExportDetails = {},
  ) {
    const code = PDF_STAGE_CODE[stage];
    super(`${code}: ${cause.message}`);
    this.name = 'PdfExportError';
    this.code = code;
    this.details = details;
  }
}
