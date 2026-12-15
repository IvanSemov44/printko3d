import { z } from 'zod';
import { formMessages } from '../../i18n';

const { key } = formMessages;

/**
 * Sign-in to the admin panel (decision 0040). The email is sent without the spaces around it and is only checked for its shape:
 * one "@", no spaces, and a dot in the domain. The password is only checked for being present: its rules belong to the server.
 */
export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, key('auth.error.emailRequired'))
    .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, key('auth.error.emailInvalid')),
  password: z.string().min(1, key('auth.error.passwordRequired')),
});
