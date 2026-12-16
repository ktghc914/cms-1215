import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env/environment';

import { MenuAuthorizationService } from './menu-authorization.service';
import { USER_AUTHORIZATION } from './testing';

describe('MenuAuthorizationService', () => {
  const base = `${environment.apiBaseUrl}/menuAuthorization`;
  let service: MenuAuthorizationService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(MenuAuthorizationService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('GETs a role by its encoded id', () => {
    let result: unknown;
    service.get('Sales Team').subscribe((r) => (result = r));

    const req = http.expectOne(`${base}/Sales%20Team`);
    expect(req.request.method).toBe('GET');
    req.flush(USER_AUTHORIZATION);

    expect(result).toEqual(USER_AUTHORIZATION);
  });

  it('PUTs the full set of item ids', () => {
    service.save('User', ['AppUser', 'Course']).subscribe();

    const req = http.expectOne(`${base}/User`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ menuItemIds: ['AppUser', 'Course'] });
    req.flush(null);
  });
});
