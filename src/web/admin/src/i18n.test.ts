import { describe, expect, it } from 'vitest';
import { message } from './i18n';
import bg from './locales/bg.json';

describe('message', () => {
  it('gives undefined when the field has no error', () => {
    expect(message(undefined)).toBeUndefined();
    expect(message({})).toBeUndefined();
  });

  it('gives the text of a key from the translation file', () => {
    expect(message({ message: 'auth.error.emailRequired' })).toBe(bg['auth.error.emailRequired']);
  });

  it('gives the general error of a field for a message that is not a key', () => {
    expect(message({ message: 'Too small: expected string to have >=1 characters' })).toBe(
      bg['form.error.invalid'],
    );
  });
});
