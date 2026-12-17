import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { AuthService, FORCED_CHANGE_ROUTE } from './auth.service';

/** App routes need a (non-expired) token in session storage; otherwise go to /login and come back after. */
export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  if (auth.isAuthenticated()) {
    // A default-password (restricted) session may only use the forced change-password page.
    return auth.mustChangePassword() ? inject(Router).createUrlTree([FORCED_CHANGE_ROUTE]) : true;
  }

  if (auth.token()) auth.clearSession(); // expired
  const returnUrl = state.url && state.url !== '/' ? state.url : undefined;
  return inject(Router).createUrlTree(['/login'], {
    queryParams: returnUrl ? { returnUrl } : {},
  });
};

/** The forced change-password page: only for a signed-in restricted session; everyone else goes where they belong. */
export const forcedChangeGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (!auth.isAuthenticated()) {
    if (auth.token()) auth.clearSession(); // expired
    return router.createUrlTree(['/login']);
  }
  return auth.mustChangePassword() ? true : router.createUrlTree(['/']);
};
