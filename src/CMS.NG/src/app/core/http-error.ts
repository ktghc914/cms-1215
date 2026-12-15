import { HttpErrorResponse } from '@angular/common/http';

/** Turns an API error into a short message for a toast. */
export function httpErrorMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) return '無法連線到 API 伺服器';
    const body = error.error as { title?: string } | null;
    if (body?.title) return body.title;
    return `${error.status} ${error.statusText}`;
  }
  return '發生未預期的錯誤';
}
