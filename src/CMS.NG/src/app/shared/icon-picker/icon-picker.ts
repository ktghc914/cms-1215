import { Component, forwardRef, input, signal } from '@angular/core';
import { ControlValueAccessor, FormsModule, NG_VALUE_ACCESSOR } from '@angular/forms';
import { SelectModule } from 'primeng/select';

import { PRIME_ICONS } from './primeicons';

export interface IconOption {
  label: string;
  value: string;
}

/** Every PrimeIcons class as a dropdown option, e.g. `{ label: 'users', value: 'pi pi-users' }`. */
export const ICON_OPTIONS: IconOption[] = PRIME_ICONS.map((name) => ({
  label: name,
  value: `pi pi-${name}`,
}));

/**
 * Searchable PrimeIcons dropdown with a preview, as a form control.
 * Value: the full class string (`'pi pi-users'`) or null.
 * Usage: `<app-icon-picker formControlName="icon" inputId="icon" />`.
 */
@Component({
  selector: 'app-icon-picker',
  imports: [FormsModule, SelectModule],
  templateUrl: './icon-picker.html',
  styles: '.icon-option { display: inline-flex; align-items: center; gap: 0.5rem; }',
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => IconPicker), multi: true },
  ],
})
export class IconPicker implements ControlValueAccessor {
  readonly inputId = input<string>();
  readonly placeholder = input('選擇圖示');

  readonly options = ICON_OPTIONS;
  readonly value = signal<string | null>(null);
  readonly disabled = signal(false);

  private onChange: (value: string | null) => void = () => {};
  private onTouched: () => void = () => {};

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

  changed(value: string | null): void {
    this.value.set(value ?? null);
    this.onChange(value ?? null);
  }

  touched(): void {
    this.onTouched();
  }

  /** Name shown next to the preview: 'pi pi-users' -> 'users'. */
  label(value: string): string {
    return value.replace(/^pi pi-/, '');
  }
}
