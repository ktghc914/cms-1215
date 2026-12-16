import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { providePrimeNG } from 'primeng/config';
import { Select } from 'primeng/select';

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

  function select(): Select {
    return fixture.debugElement.query(By.directive(Select)).componentInstance as Select;
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Host],
      providers: [provideNoopAnimations(), providePrimeNG()],
    }).compileComponents();
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable(); // NgModel writes its value asynchronously
    fixture.detectChanges();
  });

  it('lists every PrimeIcons class as { label, value } options', () => {
    const options = select().options as { label: string; value: string }[];

    expect(PRIME_ICONS.length).toBeGreaterThan(300);
    expect(options.length).toBe(PRIME_ICONS.length);
    expect(options).toContain({ label: 'users', value: 'pi pi-users' });
  });

  it('is searchable, clearable and virtual-scrolled', () => {
    const s = select();

    expect(s.filter).toBeTrue();
    expect(s.filterBy).toBe('label');
    expect(s.showClear).toBeTrue();
    expect(s.virtualScroll).toBeTrue();
    expect(s.inputId).toBe('icon');
  });

  it('shows the current value with an icon preview', () => {
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('i.pi.pi-users')).not.toBeNull();
    expect(el.textContent).toContain('users');
  });

  it('writes a value set from the form', async () => {
    host.icon.setValue('pi pi-home');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('i.pi.pi-home')).not.toBeNull();
  });

  it('reports a picked icon back to the form', () => {
    select().onOptionSelect(new Event('click'), { label: 'folder', value: 'pi pi-folder' });

    expect(host.icon.value).toBe('pi pi-folder');
  });

  it('reports null when cleared', () => {
    select().clear(new Event('click'));

    expect(host.icon.value).toBeNull();
  });

  it('follows the form control disabled state', () => {
    host.icon.disable();
    fixture.detectChanges();

    expect(select().$disabled()).toBeTrue();
  });
});
