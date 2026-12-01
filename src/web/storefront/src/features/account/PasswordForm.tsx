import { changeCustomerPassword } from '@storefront/shared';
import { useMutation } from '@tanstack/react-query';
import { useState, type SyntheticEvent } from 'react';
import { FormField } from '../../components/FormField';
import { useT } from '../store-settings/useStoreSettings';
import { passwordFailure } from './accountErrors';
import { firstInvalid, validatePasswordChange, type AccountErrors } from './accountValidation';

export function PasswordForm() {
  const t = useT();
  const [currentPassword, setCurrentPassword] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<AccountErrors>({});
  const change = useMutation({
    mutationFn: () => changeCustomerPassword({ currentPassword, newPassword: password }),
    onSuccess: () => {
      setCurrentPassword('');
      setPassword('');
    },
  });

  function submit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    change.reset();
    const found = validatePasswordChange({ currentPassword, password });
    setErrors(found);
    const first = firstInvalid(found, ['currentPassword', 'password']);
    if (first !== undefined) {
      const element = event.currentTarget.elements.namedItem(first);
      if (element instanceof HTMLElement) {
        element.focus();
      }
      return;
    }
    change.mutate();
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
            value={currentPassword}
            onChange={(event) => {
              setCurrentPassword(event.target.value);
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
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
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
