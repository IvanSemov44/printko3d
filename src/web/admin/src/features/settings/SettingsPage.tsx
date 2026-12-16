import { useState } from 'react';
import { t } from '../../i18n';
import { SettingsForm } from './SettingsForm';
import { useAdminStoreSettings } from './useStoreSettings';

/** The screen of the shop settings: loads them with their version and shows the form. */
export function SettingsPage() {
  const query = useAdminStoreSettings();
  // A new key builds the form again from the settings that were just loaded (after a version conflict).
  const [formKey, setFormKey] = useState(0);

  if (query.isPending) {
    return <p role="status">{t('settings.loading')}</p>;
  }
  if (query.isError) {
    return (
      <>
        <p role="alert" className="form-error">
          {t('settings.error.loadFailed')}
        </p>
        <button
          type="button"
          onClick={() => {
            void query.refetch();
          }}
        >
          {t('settings.retry')}
        </button>
      </>
    );
  }

  return (
    <SettingsForm
      key={formKey}
      settings={query.data}
      onReload={() => {
        void query.refetch().then((result) => {
          if (result.isSuccess) {
            setFormKey((key) => key + 1);
          }
        });
      }}
    />
  );
}
