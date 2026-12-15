import { describe, expect, it } from 'vitest';
import { formMessages, type MessageKey } from '../../i18n';
import { myOrderSchema } from './myOrderValidation';

type MyOrderErrors = Partial<Record<'number' | 'email', MessageKey>>;

const NUMBER = '12345678';
const EMAIL = 'buyer@example.test';

/** The errors of the schema as the form shows them: the text key of the first failed check of each field. */
function errorsOf(values: { number: string; email: string }): MyOrderErrors {
  const result = myOrderSchema.safeParse(values);
  const errors: MyOrderErrors = {};
  for (const issue of result.error?.issues ?? []) {
    const field = issue.path[0] as keyof MyOrderErrors;
    errors[field] ??= formMessages.read(issue);
  }
  return errors;
}

describe('myOrderSchema: the number', () => {
  // Every way of typing the number is in the tests of parseOrderNumber; these check that the schema uses it.
  it('reads a typed number as the number of the order', () => {
    expect(myOrderSchema.parse({ number: ' PR-12345678 ', email: EMAIL }).number).toBe(12345678);
  });

  it('marks a number that parseOrderNumber refuses', () => {
    expect(errorsOf({ number: 'PR-1234567x', email: EMAIL })).toEqual({
      number: 'myOrder.error.numberInvalid',
    });
  });
});

describe('myOrderSchema: the email', () => {
  it.each(['a@b.co', ' buyer@example.test '])('accepts %s', (typed) => {
    expect(errorsOf({ number: NUMBER, email: typed })).toEqual({});
  });

  it('sends the email without the spaces around it', () => {
    expect(myOrderSchema.parse({ number: NUMBER, email: ' buyer@example.test ' }).email).toBe(
      'buyer@example.test',
    );
  });

  it.each(['', 'buyer', 'buyer@', '@example.test', 'buyer@example', 'bu yer@example.test'])(
    'refuses %s',
    (typed) => {
      expect(errorsOf({ number: NUMBER, email: typed })).toEqual({
        email: 'myOrder.error.emailInvalid',
      });
    },
  );
});
