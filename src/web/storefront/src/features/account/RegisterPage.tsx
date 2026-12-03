import { focusField, useFormValues } from '@storefront/shared';
import { useState, type SyntheticEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { FormField } from '../../components/FormField';
import { PageMeta } from '../seo/PageMeta';
import { useT } from '../store-settings/useStoreSettings';
import type { MessageKey } from '../../i18n';
import { passwordFailure, registerSignInFailure } from './accountErrors';
import {
  firstInvalid,
  PASSWORD_MIN_LENGTH,
  validateRegistration,
  type AccountErrors,
} from './accountValidation';
import { ExternalSignInButtons } from './ExternalSignInButtons';
import { useRegister } from './useAccountMutations';

/**
 * `/account/register`. Makes an account (decision 0039). The answer is the same for an address that already has one, so the
 * page tries to sign the buyer in with what was typed: it works for a new account, and for an old one only with its password.
 */
export function RegisterPage() {
  const t = useT();
  const { values, setValue } = useFormValues({ name: '', email: '', password: '' });
  const [errors, setErrors] = useState<AccountErrors>({});
  // Set when the account is accepted but the buyer is not signed in; `failure` when that was not a refused password.
  const [accepted, setAccepted] = useState<{ failure: MessageKey | null } | null>(null);
  const register = useRegister();
  const navigate = useNavigate();

  function submit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    // One message for one try: the error of the server from the try before goes away.
    register.reset();
    const found = validateRegistration(values);
    setErrors(found);
    const first = firstInvalid(found, ['name', 'email', 'password']);
    if (first !== undefined) {
      focusField(event.currentTarget, first);
      return;
    }
    register.mutate(
      { email: values.email.trim(), password: values.password, name: values.name.trim() },
      {
        // Called only while this page is shown: a buyer who has gone elsewhere stays there.
        onSuccess: (result) => {
          if (result.customer !== null) {
            void navigate('/account');
          } else {
            setAccepted({
              failure: result.signInFailed ? registerSignInFailure(result.error) : null,
            });
          }
        },
      },
    );
  }

  if (accepted !== null) {
    return (
      <>
        <PageMeta pageTitle={t('account.register.title')} noindex />
        <h1>{t('account.register.title')}</h1>
        <p role="status">{t('account.register.done')}</p>
        {accepted.failure !== null && <p role="alert">{t(accepted.failure)}</p>}
        <Link className="button" to="/account/login">
          {t('account.login.title')}
        </Link>
      </>
    );
  }

  return (
    <>
      <PageMeta pageTitle={t('account.register.title')} noindex />
      <h1>{t('account.register.title')}</h1>
      <form noValidate onSubmit={submit} className="checkout-fields">
        {register.isError && <p role="alert">{t(passwordFailure(register.error))}</p>}
        <FormField
          id="register-name"
          name="name"
          label={t('account.name')}
          error={errors.name === undefined ? undefined : t(errors.name)}
        >
          {(control) => (
            <input
              {...control}
              type="text"
              autoComplete="name"
              value={values.name}
              onChange={(event) => {
                setValue('name', event.target.value);
              }}
            />
          )}
        </FormField>
        <FormField
          id="register-email"
          name="email"
          label={t('account.email')}
          error={errors.email === undefined ? undefined : t(errors.email)}
        >
          {(control) => (
            <input
              {...control}
              type="email"
              autoComplete="email"
              value={values.email}
              onChange={(event) => {
                setValue('email', event.target.value);
              }}
            />
          )}
        </FormField>
        <FormField
          id="register-password"
          name="password"
          label={t('account.password')}
          hint={t('account.passwordHint', { count: PASSWORD_MIN_LENGTH })}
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
        <button type="submit" className="button" disabled={register.isPending}>
          {register.isPending ? t('account.register.submitting') : t('account.register.submit')}
        </button>
      </form>
      <ExternalSignInButtons />
      <p>
        {t('account.register.haveAccount')}{' '}
        <Link to="/account/login">{t('account.login.title')}</Link>
      </p>
    </>
  );
}
