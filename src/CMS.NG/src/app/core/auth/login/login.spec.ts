import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router, provideRouter } from '@angular/router';
import { providePrimeNG } from 'primeng/config';
import { of, throwError } from 'rxjs';

import { AuthService } from '../auth.service';
import { makeProfile } from '../testing';
import { Login } from './login';

describe('Login', () => {
  let fixture: ComponentFixture<Login>;
  let el: HTMLElement;
  let auth: jasmine.SpyObj<AuthService>;
  let navigateByUrl: jasmine.Spy;

  beforeEach(async () => {
    auth = jasmine.createSpyObj<AuthService>('AuthService', ['login']);
    await TestBed.configureTestingModule({
      imports: [Login],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        providePrimeNG(),
        { provide: AuthService, useValue: auth },
      ],
    }).compileComponents();
    navigateByUrl = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
  });

  function create(returnUrl?: string) {
    fixture = TestBed.createComponent(Login);
    if (returnUrl !== undefined) fixture.componentRef.setInput('returnUrl', returnUrl);
    fixture.detectChanges();
    el = fixture.nativeElement;
  }

  function fill(userId: string, password: string) {
    const user = el.querySelector<HTMLInputElement>('#userId')!;
    const pass = el.querySelector<HTMLInputElement>('#password')!;
    user.value = userId;
    user.dispatchEvent(new Event('input'));
    pass.value = password;
    pass.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function submit() {
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  }

  it('posts { userId, password } (userId trimmed) and goes home', () => {
    auth.login.and.returnValue(of(makeProfile()));
    create();

    fill('  admin@example.com ', ' p@ss ');
    submit();

    expect(auth.login).toHaveBeenCalledWith({ userId: 'admin@example.com', password: ' p@ss ' });
    expect(navigateByUrl).toHaveBeenCalledWith('/');
  });

  it('returns to the returnUrl after login', () => {
    auth.login.and.returnValue(of(makeProfile()));
    create('/courses/7/edit');

    fill('admin@example.com', 'x');
    submit();

    expect(navigateByUrl).toHaveBeenCalledWith('/courses/7/edit');
  });

  for (const bad of ['https://evil.example', '//evil.example', '/login', 'courses']) {
    it(`ignores an unsafe returnUrl "${bad}"`, () => {
      auth.login.and.returnValue(of(makeProfile()));
      create(bad);

      fill('admin@example.com', 'x');
      submit();

      expect(navigateByUrl).toHaveBeenCalledWith('/');
    });
  }

  it('does not call the API while a field is empty', () => {
    create();
    fill('admin@example.com', '');
    submit();

    expect(auth.login).not.toHaveBeenCalled();
    expect(el.textContent).toContain('請輸入密碼');
  });

  it('shows a generic error on 401 and stays on the page', () => {
    auth.login.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 401, error: { title: 'Invalid credentials.' } })),
    );
    create();

    fill('admin@example.com', 'wrong');
    submit();

    expect(el.textContent).toContain('帳號或密碼錯誤');
    expect(navigateByUrl).not.toHaveBeenCalled();
    expect(fixture.componentInstance.submitting()).toBeFalse();
  });

  it('shows the connection error when the API is down', () => {
    auth.login.and.returnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    create();

    fill('admin@example.com', 'x');
    submit();

    expect(el.textContent).toContain('無法連線到 API 伺服器');
  });
});
