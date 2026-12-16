import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';

import { SERVER_ERROR_SUMMARY, authInterceptor } from '../auth/auth.interceptor';
import { AuthService, LOGIN_URL } from '../auth/auth.service';
import { makeProfile, signIn } from '../auth/testing';
import { MY_MENU_URL, MenuService } from './menu.service';
import { MY_MENU } from './testing';

@Component({ template: '' })
class Blank {}

describe('MenuService', () => {
  let http: HttpTestingController;
  let toast: jasmine.Spy;

  beforeEach(() => sessionStorage.clear());
  afterEach(() => {
    http.verify();
    sessionStorage.clear();
  });

  /** Creates the service as app start does; effects run on TestBed.tick(). */
  function start(): MenuService {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([{ path: 'login', component: Blank }]),
        MessageService,
      ],
    });
    http = TestBed.inject(HttpTestingController);
    toast = spyOn(TestBed.inject(MessageService), 'add');
    const service = TestBed.inject(MenuService);
    TestBed.tick();
    return service;
  }

  it('fetches the menu on start when signed in, and keeps it in memory only', () => {
    signIn({ role: 'User' });
    const service = start();
    expect(service.loaded()).toBeFalse();

    const req = http.expectOne(MY_MENU_URL);
    expect(req.request.method).toBe('GET');
    req.flush(structuredClone(MY_MENU));

    expect(service.tree()).toEqual(MY_MENU);
    expect(service.loaded()).toBeTrue();
    expect(Object.keys(sessionStorage)).not.toContain(jasmine.stringMatching(/menu/i));
    expect(sessionStorage.length).toBe(1);   // only the auth profile
  });

  it('does not fetch when signed out', () => {
    const service = start();

    http.expectNone(MY_MENU_URL);
    expect(service.tree()).toEqual([]);
  });

  it('reload() fetches again and replaces the tree', () => {
    signIn();
    const service = start();
    http.expectOne(MY_MENU_URL).flush(structuredClone(MY_MENU));

    service.reload();
    expect(service.loaded()).toBeFalse();
    http.expectOne(MY_MENU_URL).flush([MY_MENU[0]]);

    expect(service.tree()).toEqual([MY_MENU[0]]);
    expect(service.loaded()).toBeTrue();
  });

  it('a failed fetch leaves an empty tree, marks it loaded, and the interceptor toasts the 5xx', () => {
    signIn();
    const service = start();
    http.expectOne(MY_MENU_URL).flush(structuredClone(MY_MENU));

    service.reload();
    http
      .expectOne(MY_MENU_URL)
      .flush({ title: '系統發生錯誤' }, { status: 500, statusText: 'Server Error' });

    expect(service.tree()).toEqual([]);
    expect(service.loaded()).toBeTrue();
    expect(toast).toHaveBeenCalledOnceWith(jasmine.objectContaining({ summary: SERVER_ERROR_SUMMARY }));
  });

  it('is cleared on logout and fetched again on the next login', () => {
    signIn();
    const service = start();
    http.expectOne(MY_MENU_URL).flush(structuredClone(MY_MENU));
    const auth = TestBed.inject(AuthService);

    auth.logout();
    TestBed.tick();

    expect(service.tree()).toEqual([]);
    expect(service.loaded()).toBeFalse();
    http.expectNone(MY_MENU_URL);

    auth.login({ userId: 'u', password: 'p' }).subscribe();
    http.expectOne(LOGIN_URL).flush(makeProfile({ role: 'User' }));
    TestBed.tick();

    http.expectOne(MY_MENU_URL).flush([MY_MENU[1]]);
    expect(service.tree()).toEqual([MY_MENU[1]]);
  });

  it('does not fetch again when only the UserName changes', () => {
    signIn();
    start();
    http.expectOne(MY_MENU_URL).flush(structuredClone(MY_MENU));

    TestBed.inject(AuthService).updateUserName('新名字').subscribe();
    http.expectOne({ method: 'PUT' }).flush({ userId: 'admin@example.com', userName: '新名字', roleIds: [] });
    TestBed.tick();

    http.expectNone(MY_MENU_URL);
  });
});
