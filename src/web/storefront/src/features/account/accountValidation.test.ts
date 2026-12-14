import { describe, expect, it } from 'vitest';
import type { z } from 'zod';
import { formMessages, type MessageKey } from '../../i18n';
import {
  forgotPasswordSchema,
  loginSchema,
  passwordChangeSchema,
  registrationSchema,
  resetPasswordSchema,
} from './accountValidation';

type AccountField = 'name' | 'email' | 'password' | 'currentPassword';
type AccountErrors = Partial<Record<AccountField, MessageKey>>;

const EMAIL = 'buyer@example.test';
const PASSWORD = 'a made-up password';
/** A non-breaking space, which trim() removes too. */
const NBSP = String.fromCharCode(0xa0);

/** The errors of a schema as the form shows them: the text key of the first failed check of each field. */
function errorsOf(schema: z.ZodType, values: unknown): AccountErrors {
  const result = schema.safeParse(values);
  const errors: AccountErrors = {};
  for (const issue of result.error?.issues ?? []) {
    const field = issue.path[0] as AccountField;
    errors[field] ??= formMessages.read(issue);
  }
  return errors;
}

function loginErrors(values: { email: string; password: string }): AccountErrors {
  return errorsOf(loginSchema, values);
}

function registrationErrors(values: {
  name: string;
  email: string;
  password: string;
}): AccountErrors {
  return errorsOf(registrationSchema, values);
}

function forgotPasswordErrors(values: { email: string }): AccountErrors {
  return errorsOf(forgotPasswordSchema, values);
}

function resetPasswordErrors(values: { password: string }): AccountErrors {
  return errorsOf(resetPasswordSchema, values);
}

function passwordChangeErrors(values: {
  currentPassword: string;
  password: string;
}): AccountErrors {
  return errorsOf(passwordChangeSchema, values);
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

describe('the form for a forgotten password', () => {
  it.each<[string, { email: string }, AccountErrors]>([
    ['an email', { email: EMAIL }, {}],
    ['an empty form', { email: '' }, { email: 'account.error.emailInvalid' }],
    [
      'something that is not an address',
      { email: 'not an address' },
      { email: 'account.error.emailInvalid' },
    ],
    ['spaces around the email', { email: `  ${EMAIL}${NBSP}` }, {}],
    [
      'an email without a dot after @',
      { email: 'buyer@example' },
      { email: 'account.error.emailInvalid' },
    ],
  ])('%s', (_, values, expected) => {
    expect(forgotPasswordErrors(values)).toEqual(expected);
  });
});

describe('the form for a new password from the link', () => {
  it.each<[string, { password: string }, AccountErrors]>([
    ['an empty form', { password: '' }, { password: 'account.error.passwordTooShort' }],
    [
      'a password of 11 characters',
      { password: 'x'.repeat(11) },
      { password: 'account.error.passwordTooShort' },
    ],
    ['a password of 12 characters', { password: 'x'.repeat(12) }, {}],
    ['a password of 12 spaces, which the server decides on', { password: ' '.repeat(12) }, {}],
  ])('%s', (_, values, expected) => {
    expect(resetPasswordErrors(values)).toEqual(expected);
  });
});

describe('the form for a change of the password', () => {
  const FILLED = { currentPassword: PASSWORD, password: 'x'.repeat(12) };

  it.each<[string, { currentPassword: string; password: string }, AccountErrors]>([
    ['a filled form', FILLED, {}],
    [
      'an empty form',
      { currentPassword: '', password: '' },
      {
        currentPassword: 'account.error.passwordRequired',
        password: 'account.error.passwordTooShort',
      },
    ],
    [
      'no current password',
      { ...FILLED, currentPassword: '' },
      { currentPassword: 'account.error.passwordRequired' },
    ],
    [
      'a current password of spaces, which the server decides on',
      { ...FILLED, currentPassword: '   ' },
      {},
    ],
    [
      'a short current password, which the server decides on',
      { ...FILLED, currentPassword: 'x' },
      {},
    ],
    [
      'a new password of 11 characters',
      { ...FILLED, password: 'x'.repeat(11) },
      { password: 'account.error.passwordTooShort' },
    ],
    [
      'a new password of 12 spaces, which the server decides on',
      { ...FILLED, password: ' '.repeat(12) },
      {},
    ],
  ])('%s', (_, values, expected) => {
    expect(passwordChangeErrors(values)).toEqual(expected);
  });
});
