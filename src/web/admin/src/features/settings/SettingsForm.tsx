import { zodResolver } from '@hookform/resolvers/zod';
import {
  FormField,
  hasEnoughPrimaryColorContrast,
  isHexColor,
  MIN_PRIMARY_COLOR_CONTRAST,
  primaryColorContrast,
  readableTextColor,
  type AdminStoreSettings,
} from '@storefront/shared';
import { useForm, useWatch } from 'react-hook-form';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { message, t, type MessageKey } from '../../i18n';
import { CURRENCIES, LOCALES, NAME_MAX_LENGTH, settingsSchema } from './settingsValidation';
import { useSettingsSubmit } from './useSettingsSubmit';

/** The ratio rounded down to one decimal, so 2.997 is never shown as "3.0" next to the word "too low". */
function formatRatio(ratio: number, locale: string): string {
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(Math.floor(ratio * 10) / 10);
}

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

export interface SettingsFormProps {
  settings: AdminStoreSettings;
  onReload: () => void;
}

/** The form of the shop settings, with the questions asked before a change of the currency or of the demo bar. */
export function SettingsForm({ settings, onReload }: SettingsFormProps) {
  // The error of the field stays until the next try, as the administrator types (decision 0040).
  const {
    register,
    handleSubmit,
    setValue,
    setError,
    control,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(settingsSchema),
    defaultValues: {
      storeName: settings.storeName,
      defaultCurrency: settings.defaultCurrency,
      defaultLocale: settings.defaultLocale,
      contactEmail: settings.contactEmail,
      contactPhone: settings.contactPhone,
      primaryColor: settings.primaryColor,
      isDemo: settings.isDemo,
    },
    reValidateMode: 'onSubmit',
  });
  const [primaryColor, defaultLocale] = useWatch({
    control,
    name: ['primaryColor', 'defaultLocale'],
  });
  const { onSubmit, onChange, formError, conflict, saved, asking, answerYes, answerNo, isPending } =
    useSettingsSubmit({ settings, handleSubmit, setError, setValue });

  // The currencies and languages of the choice include the current one, even if the list of the form does not.
  const currencies = [...new Set([settings.defaultCurrency, ...CURRENCIES])];
  const locales = [...new Set([settings.defaultLocale, ...LOCALES])];

  const colorIsHex = isHexColor(primaryColor);
  const contrast = colorIsHex ? primaryColorContrast(primaryColor) : null;
  const colorHint = [
    t('settings.form.primaryColorHint'),
    contrast === null
      ? null
      : t(
          hasEnoughPrimaryColorContrast(primaryColor)
            ? 'settings.color.contrastOk'
            : 'settings.color.contrastLow',
          {
            ratio: formatRatio(contrast, defaultLocale),
            min: MIN_PRIMARY_COLOR_CONTRAST,
          },
        ),
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <form onSubmit={onSubmit} onChange={onChange} noValidate aria-labelledby="settings-title">
      <h2 id="settings-title">{t('settings.title')}</h2>

      {conflict ? (
        <div role="alert" className="form-error">
          <p>{t('settings.error.versionConflict')}</p>
          <button type="button" onClick={onReload}>
            {t('settings.reload')}
          </button>
        </div>
      ) : null}
      {formError ? (
        <p role="alert" className="form-error">
          {t(formError)}
        </p>
      ) : null}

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

      <FormField
        id="settings-color"
        name="primaryColor"
        label={t('settings.form.primaryColor')}
        hint={colorHint}
        error={message(errors.primaryColor)}
      >
        {(control) => (
          <>
            <div className="color-row">
              <input
                type="color"
                aria-label={t('settings.form.colorPicker')}
                value={colorIsHex ? primaryColor.toLowerCase() : '#000000'}
                onChange={(event) => {
                  setValue('primaryColor', event.target.value);
                }}
              />
              <input
                {...control}
                {...register('primaryColor')}
                type="text"
                autoComplete="off"
                spellCheck={false}
              />
            </div>
            {colorIsHex ? (
              <p className="color-preview-row">
                <span>{t('settings.color.preview')}</span>
                <span
                  className="color-preview"
                  style={{
                    backgroundColor: primaryColor,
                    borderColor: primaryColor,
                    color: readableTextColor(primaryColor),
                  }}
                >
                  {t('settings.color.previewButton')}
                </span>
              </p>
            ) : null}
          </>
        )}
      </FormField>

      <div className="field-check">
        <input id="settings-demo" {...register('isDemo')} type="checkbox" />
        <label htmlFor="settings-demo">{t('settings.form.demo')}</label>
      </div>

      <p className="field-hint">{t('settings.form.reloadNote')}</p>

      <div className="form-actions">
        <button type="submit" disabled={isPending}>
          {isPending ? t('settings.form.saving') : t('settings.form.save')}
        </button>
      </div>
      <p role="status">{saved ? t('settings.saved') : ''}</p>

      <ConfirmDialog
        open={asking === 'currency'}
        title={t('settings.currencyDialog.title')}
        confirmLabel={t('settings.currencyDialog.confirm')}
        cancelLabel={t('settings.currencyDialog.cancel')}
        onConfirm={answerYes}
        onCancel={answerNo}
      >
        <p>{t('settings.currencyDialog.message')}</p>
      </ConfirmDialog>
      <ConfirmDialog
        open={asking === 'demo'}
        title={t('settings.demoDialog.title')}
        confirmLabel={t('settings.demoDialog.confirm')}
        cancelLabel={t('settings.demoDialog.cancel')}
        onConfirm={answerYes}
        onCancel={answerNo}
      >
        <p>{t('settings.demoDialog.message')}</p>
      </ConfirmDialog>
    </form>
  );
}
