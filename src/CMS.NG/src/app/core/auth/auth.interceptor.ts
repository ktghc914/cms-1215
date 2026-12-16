import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { MessageService } from 'primeng/api';
import { catchError, throwError } from 'rxjs';

import { environment } from '@env/environment';
import { httpErrorMessage, isServerError } from '../http-error';
import { AuthService, LOGIN_URL } from './auth.service';

/** Summary of the global toast for 500-class API errors. */
export const SERVER_ERROR_SUMMARY = '系統錯誤';

/**
 * Adds `Authorization: Bearer <token>` to API requests and handles the errors every page shares:
 * - 401 signs the user out (back to /login). The login call's own 401 (bad password) is left to the login page.
 * - 5xx shows one error toast with the API's safe `title`; pages skip their own toast for these (`toastHttpError`).
 * Other statuses (400 validation, 403, 404, 409) are left to the page. The error is always rethrown.
 * Only requests to `environment.apiBaseUrl` get the token, so it never leaks to other origins.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const messages = inject(MessageService);
  if (!req.url.startsWith(environment.apiBaseUrl)) return next(req);

  const isLogin = req.url === LOGIN_URL;
  const token = auth.token();
  const request =
    token && !isLogin ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;

  return next(request).pipe(
    catchError((error: unknown) => {
      if (!isLogin && error instanceof HttpErrorResponse && error.status === 401) {
        auth.handleUnauthorized();
      } else if (isServerError(error)) {
        messages.add({ severity: 'error', summary: SERVER_ERROR_SUMMARY, detail: httpErrorMessage(error) });
      }
      return throwError(() => error);
    }),
  );
};
