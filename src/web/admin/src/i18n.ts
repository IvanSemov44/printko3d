import { createFormMessages, createTranslator } from '@storefront/shared';
import bg from './locales/bg.json';

export type MessageKey = keyof typeof bg;

export const t = createTranslator<MessageKey>(bg);

/**
 * The messages of the forms are text keys (decision 0040): `key` in a schema, `read` for the error of a field. A message that is
 * not a key shows the general error of a field.
 */
export const formMessages = createFormMessages<MessageKey>(bg, 'form.error.invalid');

/** The translated message of a field, or undefined when the field has no error. */
export function message(error: { readonly message?: string } | undefined): string | undefined {
  const key = formMessages.read(error);
  return key === undefined ? undefined : t(key);
}
