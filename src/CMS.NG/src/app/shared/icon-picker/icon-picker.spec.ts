import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { providePrimeNG } from 'primeng/config';

import { IconPicker } from './icon-picker';
import { PRIME_ICONS } from './primeicons';

@Component({
  imports: [ReactiveFormsModule, IconPicker],
  template: `<app-icon-picker [formControl]="icon" inputId="icon" />`,
})
class Host {
  readonly icon = new FormControl<string | null>('pi pi-users');
}

describe('IconPicker', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  let picker: IconPicker;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Host],
      providers: [provideNoopAnimations(), providePrimeNG()],
    }).compileComponents();

    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    fixture.detectChanges();
    picker = fixture.debugElement.query(By.directive(IconPicker)).componentInstance as IconPicker;
  });

  it('offers every PrimeIcon as { label, value: "pi pi-<name>" }', () => {
    expect(PRIME_ICONS.length).toBeGreaterThan(300);
    expect(picker.options.length).toBe(PRIME_ICONS.length);
    expect(picker.options).toContain({ label: 'users', value: 'pi pi-users' });
  });

  it('shows the form value as the selected icon', async () => {
    await fixture.whenStable(); // ngModel writes to p-select asynchronously
    fixture.detectChanges();

    expect(picker.value()).toBe('pi pi-users');
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('i.pi.pi-users')).not.toBeNull();
    expect(el.textContent).toContain('users');
  });

  it('writes a picked icon back to the form as the full class', () => {
    picker.select('pi pi-home');

    expect(host.icon.value).toBe('pi pi-home');
    expect(host.icon.touched).toBeTrue();
  });

  it('writes null back when cleared', () => {
    picker.select(null);

    expect(host.icon.value).toBeNull();
  });

  it('follows the form control being disabled', () => {
    host.icon.disable();
    fixture.detectChanges();

    expect(picker.disabled()).toBeTrue();
  });
});
