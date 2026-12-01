import { focusField, useFormValues } from '@storefront/shared';
import { useState, type SyntheticEvent } from 'react';
import { FormField } from '../../components/FormField';
import { useT } from '../store-settings/useStoreSettings';
import { passwordFailure } from './accountErrors';
import { firstInvalid, validatePasswordChange, type AccountErrors } from './accountValidation';
import { useChangePassword } from './useAccountMutations';

export function PasswordForm() {
  const t = useT();
  const { values, setValue } = useFormValues({ currentPassword: '', password: '' });
  const [errors, setErrors] = useState<AccountErrors>({});
  const change = useChangePassword();

  function submit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    change.reset();
    const found = validatePasswordChange(values);
    setErrors(found);
    const first = firstInvalid(found, ['currentPassword', 'password']);
    if (first !== undefined) {
      focusField(event.currentTarget, first);
      return;
    }
    change.mutate(
      { currentPassword: values.currentPassword, newPassword: values.password },
      {
        onSuccess: () => {
          setValue('currentPassword', '');
          setValue('password', '');
        },
      },
    );
  }

  return (
    <form noValidate onSubmit={submit} className="checkout-fields" aria-labelledby="password-title">
      <h2 id="password-title">{t('account.password.title')}</h2>
      {change.isError && <p role="alert">{t(passwordFailure(change.error))}</p>}
      {change.isSuccess && <p role="status">{t('account.password.changed')}</p>}
      <FormField
        id="current-password"
        name="currentPassword"
        label={t('account.password.current')}
        error={errors.currentPassword === undefined ? undefined : t(errors.currentPassword)}
      >
        {(control) => (
          <input
            {...control}
            type="password"
            autoComplete="current-password"
            value={values.currentPassword}
            onChange={(event) => {
              setValue('currentPassword', event.target.value);
            }}
          />
        )}
      </FormField>
      <FormField
        id="new-password"
        name="password"
        label={t('account.password.new')}
        error={errors.password === undefined ? undefined : t(errors.password)}
      >
        {(control) => (
          <input
            {...control}
            type="password"
            autoComplete="new-password"
            value={values.password}
            onChange={(event) => {
              setValue('password', event.target.value);
            }}
          />
        )}
      </FormField>
      <button type="submit" className="button" disabled={change.isPending}>
        {change.isPending ? t('account.password.saving') : t('account.password.save')}
      </button>
    </form>
  );
}
