import { AbstractControl, ValidationErrors } from '@angular/forms';

/** Required after trimming (reported as `required`): the API trims and rejects whitespace-only values too. */
export function notBlank(control: AbstractControl<string | null>): ValidationErrors | null {
  return control.value?.trim() ? null : { required: true };
}
