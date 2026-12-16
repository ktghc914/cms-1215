import { HttpErrorResponse } from '@angular/common/http';
import { MessageService } from 'primeng/api';

/** Shown when a 5xx carries no `title` (the API's generic 500 always has one). */
export const SERVER_ERROR_FALLBACK = '發生未預期的錯誤 An unexpected error occurred.';

/** Turns an API error into a short message for a toast. */
export function httpErrorMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) return '無法連線到 API 伺服器';
    const body = error.error as { title?: string } | null;
    if (body?.title) return body.title;
    if (error.status >= 500) return SERVER_ERROR_FALLBACK;
    return `${error.status} ${error.statusText}`;
  }
  return '發生未預期的錯誤';
}

/** A 500-class API response. `authInterceptor` already toasts these globally. */
export function isServerError(error: unknown): error is HttpErrorResponse {
  return error instanceof HttpErrorResponse && error.status >= 500;
}

/**
 * The page-level error toast. Skips 5xx, which `authInterceptor` has already toasted, so a server
 * error shows exactly one toast; 0 / 4xx (409, validation 400, 404 …) still toast here.
 */
export function toastHttpError(messages: MessageService, summary: string, error: unknown): void {
  if (isServerError(error)) return;
  messages.add({ severity: 'error', summary, detail: httpErrorMessage(error) });
}
