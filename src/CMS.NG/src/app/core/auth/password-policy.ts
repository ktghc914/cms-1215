import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/**
 * New-password complexity, the same rule as the API's `PasswordPolicy`: at least 8 characters and at
 * least 3 of the 4 classes uppercase A–Z, lowercase a–z, digit 0–9, symbol (ASCII punctuation).
 * Other characters (spaces, CJK, …) are allowed but don't count towards a class.
 */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MIN_CLASSES = 3;

export const PASSWORD_COMPLEXITY_MESSAGE =
  '密碼長度至少需 8 碼，且內容須至少包含四種字元的其中三種：大寫英文／小寫英文／數字／符號';
export const PASSWORD_COMPLEXITY_MESSAGE_EN =
  'Password must be at least 8 characters and contain at least 3 of the 4 classes: uppercase / lowercase / digit / symbol.';

const SYMBOL = /[!-/:-@[-`{-~]/; // every printable ASCII character that is not a letter, digit or space

export function countPasswordClasses(password: string): number {
  return [/[A-Z]/, /[a-z]/, /[0-9]/, SYMBOL].filter((re) => re.test(password)).length;
}

export function isPasswordComplexEnough(password: string): boolean {
  return password.length >= PASSWORD_MIN_LENGTH && countPasswordClasses(password) >= PASSWORD_MIN_CLASSES;
}

/** `{ complexity: true }` when a non-empty value fails the rule (empty is left to `Validators.required`). */
export const passwordComplexity: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  const value = control.value as string | null;
  return value && !isPasswordComplexEnough(value) ? { complexity: true } : null;
};

/** Group validator: `{ mismatch: true }` when both fields have a value and differ (case-sensitive). */
export function passwordsMatch(newKey: string, confirmKey: string): ValidatorFn {
  return (group: AbstractControl): ValidationErrors | null => {
    const a = group.get(newKey)?.value as string | null;
    const b = group.get(confirmKey)?.value as string | null;
    return a && b && a !== b ? { mismatch: true } : null;
  };
}
