import { HttpErrorResponse } from '@angular/common/http';
import { MessageService } from 'primeng/api';

import { SERVER_ERROR_FALLBACK, httpErrorMessage, isServerError, toastHttpError } from './http-error';

const error = (status: number, body: unknown = null) =>
  new HttpErrorResponse({ status, statusText: 'Status Text', error: body });

describe('http-error', () => {
  describe('httpErrorMessage', () => {
    it('prefers the ProblemDetails title', () => {
      expect(httpErrorMessage(error(500, { title: 'Safe message' }))).toBe('Safe message');
      expect(httpErrorMessage(error(409, { title: 'In use' }))).toBe('In use');
    });

    it('a 5xx without a title gives the generic message, never raw body text', () => {
      expect(httpErrorMessage(error(500, 'System.Exception: at Foo.Bar()'))).toBe(SERVER_ERROR_FALLBACK);
    });

    it('status 0 is "cannot connect"; other untitled errors show status + text', () => {
      expect(httpErrorMessage(error(0))).toBe('無法連線到 API 伺服器');
      expect(httpErrorMessage(error(404))).toBe('404 Status Text');
    });
  });

  it('isServerError is true for 500–599 only', () => {
    expect([0, 400, 401, 403, 404, 409, 500, 502, 503].map((s) => isServerError(error(s)))).toEqual([
      false, false, false, false, false, false, true, true, true,
    ]);
    expect(isServerError(new Error('x'))).toBeFalse();
  });

  describe('toastHttpError', () => {
    let messages: MessageService;
    let add: jasmine.Spy;

    beforeEach(() => {
      messages = new MessageService();
      add = spyOn(messages, 'add');
    });

    it('toasts 0 / 4xx with the summary and API message', () => {
      toastHttpError(messages, '儲存失敗', error(409, { title: 'Duplicate key' }));

      expect(add).toHaveBeenCalledOnceWith({ severity: 'error', summary: '儲存失敗', detail: 'Duplicate key' });
    });

    it('skips 5xx, which authInterceptor already toasted', () => {
      toastHttpError(messages, '儲存失敗', error(500, { title: 'x' }));

      expect(add).not.toHaveBeenCalled();
    });
  });
});
