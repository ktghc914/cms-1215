import { FormControl, FormGroup } from '@angular/forms';

import { countPasswordClasses, isPasswordComplexEnough, passwordComplexity, passwordsMatch } from './password-policy';

describe('password policy', () => {
  const cases: [string, boolean][] = [
    ['Abcdefg1', true], // upper + lower + digit
    ['abcdef1!', true], // lower + digit + symbol
    ['ABCDEF1!', true], // upper + digit + symbol
    ['Abcdefg!', true], // upper + lower + symbol
    ['Ab1!Ab1!', true], // all four
    ['Ab1!xyz', false], // 7 chars
    ['abcdefgh', false], // one class
    ['abcdefg1', false], // two classes
    ['ABCDEFG!', false], // two classes
    ['12345678', false], // one class
    ['abc defg 1', false], // space is not a symbol
    ['密碼密碼密碼Ab', false], // CJK doesn't count
    ['', false],
  ];
  for (const [password, expected] of cases) {
    it(`${JSON.stringify(password)} is ${expected ? 'accepted' : 'rejected'}`, () => {
      expect(isPasswordComplexEnough(password)).toBe(expected);
    });
  }

  it('counts every printable ASCII punctuation character as a symbol', () => {
    for (const c of '!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~') expect(countPasswordClasses(c)).withContext(c).toBe(1);
  });

  it('passwordComplexity leaves an empty value to Validators.required', () => {
    expect(passwordComplexity(new FormControl(''))).toBeNull();
    expect(passwordComplexity(new FormControl('short'))).toEqual({ complexity: true });
    expect(passwordComplexity(new FormControl('Abcdefg1'))).toBeNull();
  });

  it('passwordsMatch flags a case-sensitive difference once both have a value', () => {
    const group = new FormGroup(
      { a: new FormControl('Abcdefg1'), b: new FormControl('') },
      { validators: passwordsMatch('a', 'b') },
    );
    expect(group.hasError('mismatch')).toBeFalse();
    group.controls.b.setValue('abcdefg1');
    expect(group.hasError('mismatch')).toBeTrue();
    group.controls.b.setValue('Abcdefg1');
    expect(group.hasError('mismatch')).toBeFalse();
  });
});
