import { z } from 'zod';
import { formMessages } from '../../i18n';

const { key } = formMessages;

/** The shortest password the server accepts (rule 8). The server decides; this only saves a request. */
export const PASSWORD_MIN_LENGTH = 12;

/** An email is only checked for its shape and sent without the spaces around it; the server decides the rest. */
const email = z
  .string()
  .trim()
  .regex(/^\S+@\S+\.\S+$/, key('account.error.emailInvalid'));

/** A new password: only its length is checked here, as it was typed. The server decides the rest (rule 8). */
const newPassword = z.string().min(PASSWORD_MIN_LENGTH, key('account.error.passwordTooShort'));

/** Sign-in (decision 0040). The password is sent as it was typed: the server decides whether it is right. */
export const loginSchema = z.object({
  email,
  password: z.string().min(1, key('account.error.passwordRequired')),
});

/** Registration (decision 0040). The name is sent without the spaces around it. */
export const registrationSchema = z.object({
  name: z.string().trim().min(1, key('account.error.nameRequired')),
  email,
  password: newPassword,
});

/** The request for the link for a new password (decision 0040). */
export const forgotPasswordSchema = z.object({ email });

/** A new password from the link (decision 0040). The address and the token come from the link, not from the form. */
export const resetPasswordSchema = z.object({ password: newPassword });

/** A change of the password in the profile (decision 0040). The current password is sent as it was typed. */
export const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1, key('account.error.passwordRequired')),
  password: newPassword,
});
