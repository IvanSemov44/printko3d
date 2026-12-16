import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { ApiError } from './api/client';
import { createFormMessages } from './forms';

const messages = {
  'form.error.invalid': 'Провери полето.',
  'form.error.emailRequired': 'Въведи имейл.',
  'form.error.emailTaken': 'Имейлът е зает.',
};

const { key, read, showServerFieldError } = createFormMessages(messages, 'form.error.invalid');

interface SignUp {
  email: string;
  name: string;
}

describe('key and read', () => {
  it('give back the key of a failed check of a schema', () => {
    const schema = z.object({ email: z.string().min(1, key('form.error.emailRequired')) });

    const result = schema.safeParse({ email: '' });

    expect(result.success).toBe(false);
    expect(read({ message: result.error?.issues[0]?.message })).toBe('form.error.emailRequired');
  });

  it('do not compile with a key that is not in the translation file', () => {
    // @ts-expect-error The key is not in the messages, so the schema cannot use it.
    expect(key('form.error.missing')).toBe('form.error.missing');
  });

  it('read the general key for a message that is not a key, such as a text of the library', () => {
    const schema = z.object({ email: z.email() });

    const result = schema.safeParse({ email: 'not an address' });

    expect(read({ message: result.error?.issues[0]?.message })).toBe('form.error.invalid');
  });

  it('read nothing for a field without an error', () => {
    expect(read(undefined)).toBeUndefined();
    expect(read({})).toBeUndefined();
  });

  it('do not take a key from the prototype of the messages', () => {
    expect(read({ message: 'toString' })).toBe('form.error.invalid');
  });
});

describe('showServerFieldError', () => {
  const codes = {
    'account.email_taken': { status: 409, field: 'email', message: key('form.error.emailTaken') },
  } as const;

  it('puts an error of the server with a known code and its status next to its field, with the focus there', () => {
    const setError = vi.fn();

    const shown = showServerFieldError<SignUp>(
      new ApiError(409, 'account.email_taken'),
      setError,
      codes,
    );

    expect(shown).toBe(true);
    expect(setError).toHaveBeenCalledExactlyOnceWith(
      'email',
      { type: 'server', message: 'form.error.emailTaken' },
      { shouldFocus: true },
    );
  });

  it.each([
    ['an unknown code', new ApiError(400, 'account.something_else')],
    ['a known code with another status', new ApiError(400, 'account.email_taken')],
    ['no code', new ApiError(500, null)],
    ['an error that is not of the API', new TypeError('Failed to fetch')],
    ['nothing', undefined],
  ])('leaves %s to the general error of the page', (_, error) => {
    const setError = vi.fn();

    expect(showServerFieldError<SignUp>(error, setError, codes)).toBe(false);
    expect(setError).not.toHaveBeenCalled();
  });
});
