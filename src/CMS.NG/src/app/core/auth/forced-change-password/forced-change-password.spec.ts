import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router, provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';

import { AUTH_PROFILE_KEY, AuthService, CHANGE_PASSWORD_URL } from '../auth.service';
import { makeToken, signIn } from '../testing';
import { ForcedChangePassword } from './forced-change-password';

describe('ForcedChangePassword', () => {
  let fixture: ComponentFixture<ForcedChangePassword>;
  let el: HTMLElement;
  let http: HttpTestingController;
  let auth: AuthService;
  let router: Router;

  beforeEach(async () => {
    sessionStorage.clear();
    signIn({ 'pwd_change': '1' });
    await TestBed.configureTestingModule({
      imports: [ForcedChangePassword],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoopAnimations(),
        providePrimeNG(),
        MessageService,
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    router = TestBed.inject(Router);
    spyOn(router, 'navigateByUrl').and.resolveTo(true);
    fixture = TestBed.createComponent(ForcedChangePassword);
    fixture.detectChanges();
    el = fixture.nativeElement;
  });

  afterEach(() => {
    http.verify();
    sessionStorage.clear();
  });

  function type(id: string, value: string) {
    const input = el.querySelector<HTMLInputElement>(`#${id}`)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
  }

  function submit(current: string, next: string) {
    type('currentPassword', current);
    type('newPassword', next);
    type('confirmNewPassword', next);
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  }

  it('shows the change-password form and a Sign out action, and no menu links', () => {
    expect(el.querySelector('#currentPassword')).not.toBeNull();
    expect(el.querySelector('#newPassword')).not.toBeNull();
    expect(el.querySelector('#confirmNewPassword')).not.toBeNull();
    expect(el.textContent).toContain('登出');
    expect(el.querySelector('a')).toBeNull();
    expect(el.querySelector('nav, aside')).toBeNull();
  });

  it('Sign out clears the session and goes to /login', () => {
    const navigate = spyOn(router, 'navigate').and.resolveTo(true);
    [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('登出'))!.click();

    expect(sessionStorage.getItem(AUTH_PROFILE_KEY)).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/login']);
  });

  it('success stores the full token and navigates home', () => {
    const full = makeToken({ role: 'Admin' });
    submit('Default-pw1', 'N3wPassw0rd');

    http.expectOne({ method: 'POST', url: CHANGE_PASSWORD_URL }).flush({
      userId: 'admin@example.com',
      userName: 'Admin User',
      accessToken: full,
    });

    expect(auth.token()).toBe(full);
    expect(auth.mustChangePassword()).toBeFalse();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/');
  });

  it('the default-password error appears on the new-password field and keeps the restricted session', () => {
    const before = auth.token();
    submit('Default-pw1', 'N3wPassw0rd');
    const title = '新密碼不可與預設密碼相同 (New password must differ from the default password.)';

    http.expectOne(CHANGE_PASSWORD_URL).flush(
      { title, status: 400, errors: { newPassword: [title] } },
      { status: 400, statusText: 'Bad Request' },
    );
    fixture.detectChanges();

    expect(el.querySelector('[data-testid="newPassword-error"]')?.textContent?.trim()).toBe(title);
    expect(auth.token()).toBe(before);
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });
});
