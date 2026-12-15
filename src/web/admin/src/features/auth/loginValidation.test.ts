import { describe, expect, it } from 'vitest';
import { formMessages, type MessageKey } from '../../i18n';
import { loginSchema } from './loginValidation';

type LoginErrors = Partial<Record<'email' | 'password', MessageKey>>;

/** The errors of the schema as the form shows them: the text key of the first failed check of each field. */
function validateLogin(values: { email: string; password: string }): LoginErrors {
  const result = loginSchema.safeParse(values);
  const errors: LoginErrors = {};
  for (const issue of result.error?.issues ?? []) {
    const field = issue.path[0] as keyof LoginErrors;
    errors[field] ??= formMessages.read(issue);
  }
  return errors;
}

describe('loginSchema', () => {
  it('accepts an email and a password', () => {
    expect(validateLogin({ email: 'admin@example.test', password: 'x' })).toEqual({});
  });

  it('asks for both fields when they are empty', () => {
    expect(validateLogin({ email: '  ', password: '' })).toEqual({
      email: 'auth.error.emailRequired',
      password: 'auth.error.passwordRequired',
    });
  });

  it.each(['admin', 'admin@', '@example.test', 'admin@example', 'ad min@example.test'])(
    'rejects the email "%s"',
    (email) => {
      expect(validateLogin({ email, password: 'x' })).toEqual({ email: 'auth.error.emailInvalid' });
    },
  );

  it('does not judge the password beyond it being present', () => {
    expect(validateLogin({ email: 'admin@example.test', password: ' ' })).toEqual({});
  });
});
