import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';

import { AUTH_PROFILE_KEY, AuthService, PROFILE_URL, UserProfile } from '../auth.service';
import { signIn } from '../testing';
import { Profile } from './profile';

const PROFILE: UserProfile = {
  userId: 'admin@example.com',
  userName: 'Admin User',
  roleIds: ['Admin', 'User'],
};

describe('Profile', () => {
  let fixture: ComponentFixture<Profile>;
  let el: HTMLElement;
  let http: HttpTestingController;
  let auth: AuthService;
  let messages: MessageService;

  beforeEach(async () => {
    sessionStorage.clear();
    signIn({ role: ['Admin', 'User'] });
    await TestBed.configureTestingModule({
      imports: [Profile],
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
  });

  afterEach(() => {
    http.verify();
    sessionStorage.clear();
  });

  function create(profile: UserProfile = PROFILE) {
    fixture = TestBed.createComponent(Profile);
    fixture.detectChanges();
    http.expectOne({ method: 'GET', url: PROFILE_URL }).flush(structuredClone(profile));
    fixture.detectChanges();
    el = fixture.nativeElement;
  }

  const userNameInput = () => el.querySelector<HTMLInputElement>('#userName')!;
  const saveButton = () =>
    Array.from(el.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent?.includes('儲存'))!;

  function type(value: string) {
    userNameInput().value = value;
    userNameInput().dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function submit() {
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  }

  // ---- display ----

  it('shows the UserId as read-only text, not an input', () => {
    create();

    expect(el.querySelector('[data-testid="userId"]')?.textContent?.trim()).toBe('admin@example.com');
    expect(el.querySelector('#userId')).toBeNull();
    // only UserName is editable in the profile form (the password inputs live in app-change-password)
    expect(userNameInput().closest('form')!.querySelectorAll('input').length).toBe(1);
  });

  it('shows the UserName in an editable input', () => {
    create();

    expect(userNameInput().value).toBe('Admin User');
    expect(userNameInput().disabled).toBeFalse();
    expect(userNameInput().readOnly).toBeFalse();
  });

  it('shows the roles as display-only chips', () => {
    create();

    const roles = el.querySelector('[data-testid="roles"]')!;
    expect(Array.from(roles.querySelectorAll('p-chip')).map((c) => c.textContent?.trim())).toEqual([
      'Admin',
      'User',
    ]);
    expect(roles.querySelector('input, select, button, p-multiselect, p-select')).toBeNull();
  });

  it('shows a placeholder when the user has no roles', () => {
    create({ ...PROFILE, roleIds: [] });

    expect(el.querySelector('[data-testid="roles"]')?.textContent).toContain('無角色');
  });

  it('Save is disabled until the UserName changes', () => {
    create();
    expect(saveButton().disabled).toBeTrue();

    type('Renamed');
    expect(saveButton().disabled).toBeFalse();
  });

  // ---- save ----

  it('saving PUTs only the trimmed UserName and updates the shell + session storage', () => {
    create();
    type('  王小明  ');
    submit();

    const req = http.expectOne({ method: 'PUT', url: PROFILE_URL });
    expect(req.request.body).toEqual({ userName: '王小明' });
    req.flush({ ...PROFILE, userName: '王小明' });
    fixture.detectChanges();

    expect(auth.userName()).toBe('王小明');
    const stored = JSON.parse(sessionStorage.getItem(AUTH_PROFILE_KEY)!);
    expect(stored.userName).toBe('王小明');
    expect(stored.userId).toBe('admin@example.com');
    expect(userNameInput().value).toBe('王小明');
    expect(messages.add).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'success' }));
  });

  for (const blank of ['', '   ']) {
    it(`does not save a blank UserName (${JSON.stringify(blank)})`, () => {
      create();
      type(blank);
      submit();

      http.expectNone({ method: 'PUT', url: PROFILE_URL });
      expect(el.querySelector('.error')?.textContent).toContain('請輸入使用者名稱');
      expect(auth.userName()).toBe('Admin User');
    });
  }

  it('does not save a UserName over 200 characters', () => {
    create();
    type('a'.repeat(201));
    submit();

    http.expectNone({ method: 'PUT', url: PROFILE_URL });
  });

  it('keeps the shell UserName when the save fails', () => {
    create();
    type('Renamed');
    submit();

    http
      .expectOne({ method: 'PUT', url: PROFILE_URL })
      .flush({ title: 'Validation failed' }, { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();

    expect(auth.userName()).toBe('Admin User');
    expect(JSON.parse(sessionStorage.getItem(AUTH_PROFILE_KEY)!).userName).toBe('Admin User');
    expect(messages.add).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'error' }));
  });

  it('Reset restores the saved UserName', () => {
    create();
    type('Draft');

    Array.from(el.querySelectorAll<HTMLButtonElement>('button'))
      .find((b) => b.textContent?.includes('還原'))!
      .click();
    fixture.detectChanges();

    expect(userNameInput().value).toBe('Admin User');
  });

  it('reports a load error', () => {
    fixture = TestBed.createComponent(Profile);
    fixture.detectChanges();
    http.expectOne(PROFILE_URL).flush(null, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();

    expect(messages.add).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'error', summary: '讀取失敗' }));
    expect(fixture.nativeElement.querySelector('#userName')).toBeNull();
  });

  it('leaves a 500 load error to the global toast (authInterceptor), not its own', () => {
    fixture = TestBed.createComponent(Profile);
    fixture.detectChanges();
    http.expectOne(PROFILE_URL).flush(null, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();

    expect(messages.add).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('#userName')).toBeNull();
  });

  it('shows the Change Password form (separate from the UserName form) once the profile loads', () => {
    create();

    expect(el.querySelector('app-change-password')).not.toBeNull();
    expect(el.querySelectorAll('form').length).toBe(2);
    expect(el.querySelector('#currentPassword')?.closest('form')).not.toBe(userNameInput().closest('form'));
  });

  it('hides the Change Password form when the profile fails to load', () => {
    fixture = TestBed.createComponent(Profile);
    fixture.detectChanges();
    http.expectOne(PROFILE_URL).flush(null, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-change-password')).toBeNull();
  });
});
