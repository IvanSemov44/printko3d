import { describe, expect, it } from 'vitest';
import { validateLogin, validateRegistration, type AccountErrors } from './accountValidation';

const EMAIL = 'buyer@example.test';
const PASSWORD = 'a made-up password';
/** A non-breaking space, which trim() removes too. */
const NBSP = String.fromCharCode(0xa0);

function loginErrors(values: { email: string; password: string }): AccountErrors {
  return validateLogin(values);
}

function registrationErrors(values: {
  name: string;
  email: string;
  password: string;
}): AccountErrors {
  return validateRegistration(values);
}

describe('the sign-in form', () => {
  it.each<[string, { email: string; password: string }, AccountErrors]>([
    ['a filled form', { email: EMAIL, password: PASSWORD }, {}],
    [
      'an empty form',
      { email: '', password: '' },
      { email: 'account.error.emailInvalid', password: 'account.error.passwordRequired' },
    ],
    ['spaces around the email', { email: `  ${EMAIL}${NBSP}`, password: PASSWORD }, {}],
    [
      'an email without @',
      { email: 'buyer.example.test', password: PASSWORD },
      { email: 'account.error.emailInvalid' },
    ],
    [
      'an email without a dot after @',
      { email: 'buyer@example', password: PASSWORD },
      { email: 'account.error.emailInvalid' },
    ],
    [
      'an email with a space inside',
      { email: 'buyer @example.test', password: PASSWORD },
      { email: 'account.error.emailInvalid' },
    ],
    ['a password of spaces, which the server decides on', { email: EMAIL, password: '   ' }, {}],
    ['a short password, which the server decides on', { email: EMAIL, password: 'x' }, {}],
  ])('%s', (_, values, expected) => {
    expect(loginErrors(values)).toEqual(expected);
  });
});

describe('the registration form', () => {
  const FILLED = { name: 'Test Buyer', email: EMAIL, password: PASSWORD };

  it.each<[string, { name: string; email: string; password: string }, AccountErrors]>([
    ['a filled form', FILLED, {}],
    [
      'an empty form',
      { name: '', email: '', password: '' },
      {
        name: 'account.error.nameRequired',
        email: 'account.error.emailInvalid',
        password: 'account.error.passwordTooShort',
      },
    ],
    ['a name of spaces', { ...FILLED, name: ` ${NBSP} ` }, { name: 'account.error.nameRequired' }],
    [
      'spaces around the name and the email',
      { ...FILLED, name: '  Test Buyer  ', email: ` ${EMAIL} ` },
      {},
    ],
    [
      'an email without @',
      { ...FILLED, email: 'buyer.example.test' },
      { email: 'account.error.emailInvalid' },
    ],
    [
      'a password of 11 characters',
      { ...FILLED, password: 'x'.repeat(11) },
      { password: 'account.error.passwordTooShort' },
    ],
    ['a password of 12 characters', { ...FILLED, password: 'x'.repeat(12) }, {}],
    [
      'a password of 12 spaces, which the server decides on',
      { ...FILLED, password: ' '.repeat(12) },
      {},
    ],
  ])('%s', (_, values, expected) => {
    expect(registrationErrors(values)).toEqual(expected);
  });
});
