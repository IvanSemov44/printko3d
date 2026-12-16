import {
  FormField,
  hasEnoughPrimaryColorContrast,
  isHexColor,
  MIN_PRIMARY_COLOR_CONTRAST,
  primaryColorContrast,
  readableTextColor,
  type StoreSettingsInput,
} from '@storefront/shared';
import {
  useWatch,
  type Control,
  type FieldErrors,
  type UseFormRegister,
  type UseFormSetValue,
} from 'react-hook-form';
import { message, t } from '../../i18n';
import type { SettingsFormValues } from './settingsValidation';

/** The ratio rounded down to one decimal, so 2.997 is never shown as "3.0" next to the word "too low". */
function formatRatio(ratio: number, locale: string): string {
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(Math.floor(ratio * 10) / 10);
}

interface PrimaryColorFieldProps {
  register: UseFormRegister<SettingsFormValues>;
  errors: FieldErrors<SettingsFormValues>;
  control: Control<SettingsFormValues, unknown, StoreSettingsInput>;
  setValue: UseFormSetValue<SettingsFormValues>;
}

/** The main colour of the shop: a picker and a text field, its contrast with white, and a preview of a button. */
export function PrimaryColorField({ register, errors, control, setValue }: PrimaryColorFieldProps) {
  const [primaryColor, defaultLocale] = useWatch({
    control,
    name: ['primaryColor', 'defaultLocale'],
  });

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
  );
}
