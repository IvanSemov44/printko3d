import { zodResolver } from '@hookform/resolvers/zod';
import type { AdminStoreSettings } from '@storefront/shared';
import { useForm } from 'react-hook-form';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { t } from '../../i18n';
import { PrimaryColorField } from './PrimaryColorField';
import { SettingsFields } from './SettingsFields';
import { settingsSchema } from './settingsValidation';
import { useSettingsSubmit } from './useSettingsSubmit';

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
  const { onSubmit, onChange, formError, conflict, saved, asking, answerYes, answerNo, isPending } =
    useSettingsSubmit({ settings, handleSubmit, setError, setValue });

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

      <SettingsFields settings={settings} register={register} errors={errors} />
      <PrimaryColorField
        register={register}
        errors={errors}
        control={control}
        setValue={setValue}
      />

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
