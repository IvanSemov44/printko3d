import { zodResolver } from '@hookform/resolvers/zod';
import type { SyntheticEvent } from 'react';
import { useForm } from 'react-hook-form';
import { FormField } from '../../components/FormField';
import { formMessages } from '../../i18n';
import { useT } from '../store-settings/useStoreSettings';
import { passwordFailure } from './accountErrors';
import { passwordChangeSchema } from './accountValidation';
import { useChangePassword } from './useAccountMutations';

const { read } = formMessages;

export function PasswordForm() {
  const t = useT();
  // The errors of the fields stay until the next try, as the buyer types (decision 0040).
  const {
    register,
    handleSubmit,
    reset: resetFields,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(passwordChangeSchema),
    defaultValues: { currentPassword: '', password: '' },
    reValidateMode: 'onSubmit',
  });
  const change = useChangePassword();

  const send = handleSubmit((input) => {
    change.mutate(
      { currentPassword: input.currentPassword, newPassword: input.password },
      {
        onSuccess: () => {
          resetFields();
        },
      },
    );
  });

  function submit(event: SyntheticEvent<HTMLFormElement>) {
    // One message for one try: the error or the success of the try before goes away.
    change.reset();
    void send(event);
  }

  const currentPasswordError = read(errors.currentPassword);
  const passwordError = read(errors.password);

  return (
    <form noValidate onSubmit={submit} className="checkout-fields" aria-labelledby="password-title">
      <h2 id="password-title">{t('account.password.title')}</h2>
      {change.isError && <p role="alert">{t(passwordFailure(change.error))}</p>}
      {change.isSuccess && <p role="status">{t('account.password.changed')}</p>}
      <FormField
        id="current-password"
        name="currentPassword"
        label={t('account.password.current')}
        error={currentPasswordError === undefined ? undefined : t(currentPasswordError)}
      >
        {(control) => (
          <input
            {...control}
            {...register('currentPassword')}
            type="password"
            autoComplete="current-password"
          />
        )}
      </FormField>
      <FormField
        id="new-password"
        name="password"
        label={t('account.password.new')}
        error={passwordError === undefined ? undefined : t(passwordError)}
      >
        {(control) => (
          <input
            {...control}
            {...register('password')}
            type="password"
            autoComplete="new-password"
          />
        )}
      </FormField>
      <button type="submit" className="button" disabled={change.isPending}>
        {change.isPending ? t('account.password.saving') : t('account.password.save')}
      </button>
    </form>
  );
}
