import { hasEnoughPrimaryColorContrast, isHexColor } from '@storefront/shared';
import { z } from 'zod';
import { formMessages, type MessageKey } from '../../i18n';

const { key } = formMessages;

export const NAME_MAX_LENGTH = 200;
export const EMAIL_MAX_LENGTH = 320;
export const PHONE_MAX_LENGTH = 50;

/**
 * The choices of the form. They repeat the list of the API (`StoreSettingsRules`), which stays the judge: a value
 * the API does not allow is shown next to its field after the save.
 */
export const CURRENCIES = ['EUR', 'BGN'] as const;
export const LOCALES = ['bg'] as const;

const EMAIL_FORMAT = /^[^@\s]+@[^@\s.]+(\.[^@\s.]+)+$/;
const PHONE_FORMAT = /^[0-9 +\-()]+$/;

export type SettingsFieldName = Exclude<keyof SettingsFormValues, 'isDemo'>;

/**
 * The order of the fields on the screen, for the fields the server refused: the first of them gets the focus. The check in the
 * browser does not use it; react-hook-form focuses by the order the fields are registered in, which is the order of the form.
 */
export const SETTINGS_FIELD_ORDER: readonly SettingsFieldName[] = [
  'storeName',
  'defaultCurrency',
  'defaultLocale',
  'contactEmail',
  'contactPhone',
  'primaryColor',
];

/** What to say about a field the API rejected, when the browser had no objection. */
export const SERVER_REJECTED_KEYS: Record<SettingsFieldName, MessageKey> = {
  storeName: 'settings.error.serverRejected.storeName',
  defaultCurrency: 'settings.error.serverRejected.defaultCurrency',
  defaultLocale: 'settings.error.serverRejected.defaultLocale',
  contactEmail: 'settings.error.serverRejected.contactEmail',
  contactPhone: 'settings.error.serverRejected.contactPhone',
  primaryColor: 'settings.error.serverRejected.primaryColor',
};

export function isSettingsField(name: string): name is SettingsFieldName {
  return Object.hasOwn(SERVER_REJECTED_KEYS, name);
}

/**
 * The settings form (decision 0040). The API checks the same rules again and is the real judge; this shows the problem next to
 * the field without a round trip. The name and the phone are sent without the outer spaces, the colour in small letters.
 */
export const settingsSchema = z.object({
  storeName: z
    .string()
    .trim()
    .min(1, key('settings.error.nameRequired'))
    .max(NAME_MAX_LENGTH, key('settings.error.nameTooLong')),
  defaultCurrency: z
    .string()
    .refine(
      (code) => (CURRENCIES as readonly string[]).includes(code),
      key('settings.error.currencyInvalid'),
    ),
  defaultLocale: z
    .string()
    .refine(
      (code) => (LOCALES as readonly string[]).includes(code),
      key('settings.error.localeInvalid'),
    ),
  contactEmail: z
    .string()
    .min(1, key('settings.error.emailRequired'))
    .max(EMAIL_MAX_LENGTH, key('settings.error.emailTooLong'))
    .regex(EMAIL_FORMAT, key('settings.error.emailInvalid')),
  contactPhone: z
    .string()
    .trim()
    .max(PHONE_MAX_LENGTH, key('settings.error.phoneTooLong'))
    .refine(
      (phone) => phone === '' || PHONE_FORMAT.test(phone),
      key('settings.error.phoneInvalid'),
    ),
  primaryColor: z
    .string()
    .refine(isHexColor, key('settings.error.colorInvalid'))
    .refine(
      (color) => !isHexColor(color) || hasEnoughPrimaryColorContrast(color),
      key('settings.error.colorLowContrast'),
    )
    .transform((color) => color.toLowerCase()),
  isDemo: z.boolean(),
});

export type SettingsFormValues = z.input<typeof settingsSchema>;
