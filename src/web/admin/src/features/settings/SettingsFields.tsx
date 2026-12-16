import { FormField, type AdminStoreSettings } from '@storefront/shared';
import type { FieldErrors, UseFormRegister } from 'react-hook-form';
import { message, t, type MessageKey } from '../../i18n';
import {
  CURRENCIES,
  LOCALES,
  NAME_MAX_LENGTH,
  type SettingsFormValues,
} from './settingsValidation';

const CURRENCY_LABEL_KEYS: Partial<Record<string, MessageKey>> = {
  EUR: 'settings.form.currency.EUR',
  BGN: 'settings.form.currency.BGN',
};

function currencyLabel(code: string): string {
  const key = CURRENCY_LABEL_KEYS[code];
  return key === undefined ? code : t(key);
}

function localeLabel(code: string): string {
  return code === 'bg' ? t('settings.form.locale.bg') : code;
}

interface SettingsFieldsProps {
  /** The settings the form was loaded with: their currency and language are always in the choice. */
  settings: AdminStoreSettings;
  register: UseFormRegister<SettingsFormValues>;
  errors: FieldErrors<SettingsFormValues>;
}

/** The name of the shop, its currency and language, and the contacts. */
export function SettingsFields({ settings, register, errors }: SettingsFieldsProps) {
  // The currencies and languages of the choice include the current one, even if the list of the form does not.
  const currencies = [...new Set([settings.defaultCurrency, ...CURRENCIES])];
  const locales = [...new Set([settings.defaultLocale, ...LOCALES])];

  return (
    <>
      <FormField
        id="settings-store-name"
        name="storeName"
        label={t('settings.form.storeName')}
        error={message(errors.storeName)}
      >
        {(control) => (
          <input
            {...control}
            {...register('storeName')}
            type="text"
            autoComplete="off"
            maxLength={NAME_MAX_LENGTH + 100}
          />
        )}
      </FormField>

      <FormField
        id="settings-currency"
        name="defaultCurrency"
        label={t('settings.form.currency')}
        hint={t('settings.form.currencyHint')}
        error={message(errors.defaultCurrency)}
      >
        {(control) => (
          <select {...control} {...register('defaultCurrency')}>
            {currencies.map((code) => (
              <option key={code} value={code}>
                {currencyLabel(code)}
              </option>
            ))}
          </select>
        )}
      </FormField>

      <FormField
        id="settings-locale"
        name="defaultLocale"
        label={t('settings.form.locale')}
        error={message(errors.defaultLocale)}
      >
        {(control) => (
          <select {...control} {...register('defaultLocale')}>
            {locales.map((code) => (
              <option key={code} value={code}>
                {localeLabel(code)}
              </option>
            ))}
          </select>
        )}
      </FormField>

      <FormField
        id="settings-email"
        name="contactEmail"
        label={t('settings.form.contactEmail')}
        error={message(errors.contactEmail)}
      >
        {(control) => (
          <input {...control} {...register('contactEmail')} type="email" autoComplete="off" />
        )}
      </FormField>

      <FormField
        id="settings-phone"
        name="contactPhone"
        label={t('settings.form.contactPhone')}
        hint={t('settings.form.contactPhoneHint')}
        error={message(errors.contactPhone)}
      >
        {(control) => (
          <input {...control} {...register('contactPhone')} type="tel" autoComplete="off" />
        )}
      </FormField>
    </>
  );
}
