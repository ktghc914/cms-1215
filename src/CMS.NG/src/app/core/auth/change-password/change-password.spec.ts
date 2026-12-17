import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router, provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';

import { AUTH_PROFILE_KEY, AuthService, CHANGE_PASSWORD_URL } from '../auth.service';
import { PASSWORD_COMPLEXITY_MESSAGE } from '../password-policy';
import { makeToken, signIn } from '../testing';
import { ChangePassword } from './change-password';

const CURRENT = 'P@ssw0rd!';
const STRONG = 'N3wPassw0rd';

describe('ChangePassword', () => {
  let fixture: ComponentFixture<ChangePassword>;
  let el: HTMLElement;
  let http: HttpTestingController;
  let auth: AuthService;
  let messages: MessageService;
  let navigate: jasmine.Spy;

  beforeEach(async () => {
    sessionStorage.clear();
    signIn();
    await TestBed.configureTestingModule({
      imports: [ChangePassword],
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
    messages = TestBed.inject(MessageService);
    spyOn(messages, 'add');
    navigate = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    fixture = TestBed.createComponent(ChangePassword);
    fixture.detectChanges();
    el = fixture.nativeElement;
  });

  afterEach(() => {
    http.verify();
    sessionStorage.clear();
  });

  const input = (id: string) => el.querySelector<HTMLInputElement>(`#${id}`)!;
  const error = (id: string) => el.querySelector(`[data-testid="${id}-error"]`)?.textContent?.trim() ?? null;

  function type(id: string, value: string) {
    input(id).value = value;
    input(id).dispatchEvent(new Event('input'));
    input(id).dispatchEvent(new Event('blur'));
    fixture.detectChanges();
  }

  function fill(current: string, next: string, confirm: string) {
    type('currentPassword', current);
    type('newPassword', next);
    type('confirmNewPassword', confirm);
  }

  function submit() {
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  }

  // ---- fields ----

  it('has three password inputs (masked) and no hash anywhere', () => {
    for (const id of ['currentPassword', 'newPassword', 'confirmNewPassword']) {
      expect(input(id).type).withContext(id).toBe('password');
    }
    expect(el.innerHTML.toLowerCase()).not.toContain('hash');
  });

  it('shows the complexity rule as a hint before typing', () => {
    expect(el.textContent).toContain(PASSWORD_COMPLEXITY_MESSAGE);
    expect(error('newPassword')).toBeNull();
  });

  // ---- client validation ----

  it('submitting an empty form shows required errors and sends nothing', () => {
    submit();

    expect(error('currentPassword')).toContain('請輸入目前密碼');
    expect(error('newPassword')).toContain('請輸入新密碼');
    expect(error('confirmNewPassword')).toContain('請再次輸入新密碼');
    http.expectNone(CHANGE_PASSWORD_URL);
  });

  for (const weak of ['Ab1!xyz', 'short']) {
    it(`rejects a new password shorter than 8 (${weak}) with the bilingual message`, () => {
      fill(CURRENT, weak, weak);
      submit();

      expect(error('newPassword')).toContain(PASSWORD_COMPLEXITY_MESSAGE);
      expect(error('newPassword')).toContain('Password must be at least 8 characters');
      http.expectNone(CHANGE_PASSWORD_URL);
    });
  }

  for (const weak of ['abcdefghij', 'ABCDEFGHIJ', '1234567890', 'abcdefgh12', 'ABCDEFGH!!', 'abcdEFGHij']) {
    it(`rejects a new password with fewer than 3 of the 4 classes (${weak})`, () => {
      fill(CURRENT, weak, weak);
      submit();

      expect(error('newPassword')).toContain(PASSWORD_COMPLEXITY_MESSAGE);
      http.expectNone(CHANGE_PASSWORD_URL);
    });
  }

  for (const strong of ['Abcdefg1', 'abcdefg1!', 'ABCDEFG1!', 'Abcdefgh!']) {
    it(`accepts 8+ chars with 3 of the 4 classes (${strong})`, () => {
      type('newPassword', strong);

      expect(error('newPassword')).toBeNull();
      expect(component().form.controls.newPassword.valid).toBeTrue();
    });
  }

  it('shows the complexity error as soon as the field is touched', () => {
    type('newPassword', 'abc');

    expect(error('newPassword')).toContain(PASSWORD_COMPLEXITY_MESSAGE);
  });

  it('rejects a confirmation that does not match (case-sensitive)', () => {
    fill(CURRENT, STRONG, STRONG.toLowerCase());
    submit();

    expect(error('confirmNewPassword')).toContain('新密碼與確認新密碼不一致');
    http.expectNone(CHANGE_PASSWORD_URL);
  });

  it('clears the mismatch once the confirmation matches', () => {
    fill(CURRENT, STRONG, STRONG + 'x');
    type('confirmNewPassword', STRONG);

    expect(error('confirmNewPassword')).toBeNull();
    expect(component().form.valid).toBeTrue();
  });

  it('does not trim passwords', () => {
    fill(' ' + CURRENT, STRONG + ' ', STRONG + ' ');
    submit();

    const req = http.expectOne({ method: 'POST', url: CHANGE_PASSWORD_URL });
    expect(req.request.body).toEqual({
      currentPassword: ' ' + CURRENT,
      newPassword: STRONG + ' ',
      confirmNewPassword: STRONG + ' ',
    });
    req.flush({ userId: 'admin@example.com', userName: 'Admin User', accessToken: makeToken() });
  });

  // ---- API ----

  it('a valid form POSTs the three fields only, then clears the form and toasts success', () => {
    const full = makeToken({ name: 'Renamed' });
    fill(CURRENT, STRONG, STRONG);
    submit();

    const req = http.expectOne({ method: 'POST', url: CHANGE_PASSWORD_URL });
    expect(req.request.body).toEqual({ currentPassword: CURRENT, newPassword: STRONG, confirmNewPassword: STRONG });
    req.flush({ userId: 'admin@example.com', userName: 'Renamed', accessToken: full });
    fixture.detectChanges();

    expect(input('currentPassword').value).toBe('');
    expect(input('newPassword').value).toBe('');
    expect(input('confirmNewPassword').value).toBe('');
    expect(messages.add).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'success' }));
    // Still signed in, on the token the API returned.
    expect(auth.token()).toBe(full);
    expect(auth.userName()).toBe('Renamed');
    expect(JSON.parse(sessionStorage.getItem(AUTH_PROFILE_KEY)!).accessToken).toBe(full);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('a wrong current password flags the field and toasts the API message, keeping the input', () => {
    fill('Wr0ng!pass', STRONG, STRONG);
    submit();

    const title = '目前密碼不正確 (Current password is incorrect.)';
    http.expectOne(CHANGE_PASSWORD_URL).flush(
      { title, status: 400, errors: { CurrentPassword: [title] } },
      { status: 400, statusText: 'Bad Request' },
    );
    fixture.detectChanges();

    expect(error('currentPassword')).toContain('目前密碼不正確');
    expect(input('newPassword').value).toBe(STRONG);
    expect(messages.add).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'error', detail: title }));
  });

  it('the default-password refusal shows on the new-password field', () => {
    fill(CURRENT, STRONG, STRONG);
    submit();

    const title = '新密碼不可與預設密碼相同 (New password must differ from the default password.)';
    http.expectOne(CHANGE_PASSWORD_URL).flush(
      { title, status: 400, errors: { newPassword: [title] } },
      { status: 400, statusText: 'Bad Request' },
    );
    fixture.detectChanges();

    expect(error('newPassword')).toBe(title);
    expect(error('currentPassword')).toBeNull();
    expect(input('currentPassword').value).toBe(CURRENT);
  });

  it('forced mode goes home after the token is swapped', () => {
    fixture.componentRef.setInput('forced', true);
    fixture.detectChanges();
    const full = makeToken({ role: 'Admin' });
    fill(CURRENT, STRONG, STRONG);
    submit();

    http.expectOne(CHANGE_PASSWORD_URL).flush({ userId: 'admin@example.com', userName: 'Admin User', accessToken: full });

    expect(auth.token()).toBe(full);
    expect(navigate).toHaveBeenCalledWith('/');
  });

  function component(): ChangePassword {
    return fixture.componentInstance;
  }
});
