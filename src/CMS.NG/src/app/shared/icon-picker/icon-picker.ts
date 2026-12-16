import { Component, forwardRef, input, signal } from '@angular/core';
import { ControlValueAccessor, FormsModule, NG_VALUE_ACCESSOR } from '@angular/forms';
import { SelectModule } from 'primeng/select';

import { PRIME_ICONS } from './primeicons';

export interface IconOption {
  label: string;
  value: string;
}

/**
 * PrimeIcons picker for reactive forms: `<app-icon-picker formControlName="icon" inputId="icon" />`.
 * The value is the full class string (`'pi pi-users'`) or null.
 */
@Component({
  selector: 'app-icon-picker',
  imports: [FormsModule, SelectModule],
  templateUrl: './icon-picker.html',
  styles: '.icon-option { display: inline-flex; align-items: center; gap: 0.5rem; }',
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => IconPicker), multi: true }],
})
export class IconPicker implements ControlValueAccessor {
  readonly inputId = input<string>();
  readonly placeholder = input('選擇圖示');

  readonly options: IconOption[] = PRIME_ICONS.map((name) => ({ label: name, value: `pi pi-${name}` }));

  readonly value = signal<string | null>(null);
  readonly disabled = signal(false);

  private onChange: (value: string | null) => void = () => {};
  private onTouched: () => void = () => {};

  /** The option label for a class string (`'pi pi-users'` → `'users'`). */
  labelOf(value: string | null): string {
    return value?.replace(/^pi pi-/, '') ?? '';
  }

  select(value: string | null): void {
    this.value.set(value ?? null);
    this.onChange(value ?? null);
    this.onTouched();
  }

  touch(): void {
    this.onTouched();
  }

  writeValue(value: string | null): void {
    this.value.set(value || null);
  }

  registerOnChange(fn: (value: string | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled.set(isDisabled);
  }
}
