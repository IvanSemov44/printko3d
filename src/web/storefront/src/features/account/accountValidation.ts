import { z } from 'zod';
import { formMessages, type MessageKey } from '../../i18n';

const { key } = formMessages;

/** The shortest password the server accepts (rule 8). The server decides; this only saves a request. */
export const PASSWORD_MIN_LENGTH = 12;

export type AccountField = 'name' | 'email' | 'password' | 'currentPassword';
export type AccountErrors = Partial<Record<AccountField, MessageKey>>;

/** An email is only checked for its shape here; the server decides the rest. */
export function looksLikeEmail(typed: string): boolean {
  return /^\S+@\S+\.\S+$/.test(typed.trim());
}

/** The email is sent without the spaces around it; only its shape is checked, as in `looksLikeEmail`. */
const email = z
  .string()
  .trim()
  .regex(/^\S+@\S+\.\S+$/, key('account.error.emailInvalid'));

/** Sign-in (decision 0040). The password is sent as it was typed: the server decides whether it is right. */
export const loginSchema = z.object({
  email,
  password: z.string().min(1, key('account.error.passwordRequired')),
});

/** Registration (decision 0040). The name is sent without the spaces around it. */
export const registrationSchema = z.object({
  name: z.string().trim().min(1, key('account.error.nameRequired')),
  email,
  password: z.string().min(PASSWORD_MIN_LENGTH, key('account.error.passwordTooShort')),
});

export function validatePasswordChange(values: {
  currentPassword: string;
  password: string;
}): AccountErrors {
  return {
    ...(values.currentPassword === ''
      ? { currentPassword: 'account.error.passwordRequired' as const }
      : {}),
    ...(values.password.length < PASSWORD_MIN_LENGTH
      ? { password: 'account.error.passwordTooShort' as const }
      : {}),
  };
}

/** The first field with an error, in the order of the form, so the form can focus it. */
export function firstInvalid(
  errors: AccountErrors,
  order: readonly AccountField[],
): AccountField | undefined {
  return order.find((field) => errors[field] !== undefined);
}
