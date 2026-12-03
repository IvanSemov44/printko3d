import { focusField, useFormValues } from '@storefront/shared';
import { useState, type SyntheticEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { FormField } from '../../components/FormField';
import { PageMeta } from '../seo/PageMeta';
import { useT } from '../store-settings/useStoreSettings';
import { externalSignInError, isExternalSignInFailure, loginFailure } from './accountErrors';
import { firstInvalid, validateLogin, type AccountErrors } from './accountValidation';
import { ExternalSignInButtons } from './ExternalSignInButtons';
import { useSignIn } from './useAccountMutations';

/** `/account/login`. Signs the buyer in with an email and a password (decision 0039). The page is kept out of search results. */
export function LoginPage() {
  const t = useT();
  const { values, setValue } = useFormValues({ email: '', password: '' });
  const [errors, setErrors] = useState<AccountErrors>({});
  // A sign-in through a provider that did not work sends the buyer back here with the reason in the address.
  const [params, setParams] = useSearchParams();
  const providerError = externalSignInError(params.get('error'));
  const signIn = useSignIn();
  const navigate = useNavigate();

  function submit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    // One message for one try: the error of the try before and a failure of the provider go away. The advice to link
    // the provider stays, as the buyer still needs it after signing in.
    signIn.reset();
    if (isExternalSignInFailure(params.get('error'))) {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          next.delete('error');
          return next;
        },
        { replace: true },
      );
    }
    const found = validateLogin(values);
    setErrors(found);
    const first = firstInvalid(found, ['email', 'password']);
    if (first !== undefined) {
      focusField(event.currentTarget, first);
      return;
    }
    signIn.mutate(
      { email: values.email.trim(), password: values.password },
      {
        // Called only while this page is shown: a buyer who has gone elsewhere stays there.
        onSuccess: () => {
          void navigate('/account');
        },
      },
    );
  }

  return (
    <>
      <PageMeta pageTitle={t('account.login.title')} noindex />
      <h1>{t('account.login.title')}</h1>
      <form noValidate onSubmit={submit} className="checkout-fields">
        {providerError !== undefined && <p role="alert">{t(providerError)}</p>}
        {signIn.isError && <p role="alert">{t(loginFailure(signIn.error))}</p>}
        <FormField
          id="login-email"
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
          id="login-password"
          name="password"
          label={t('account.password')}
          error={errors.password === undefined ? undefined : t(errors.password)}
        >
          {(control) => (
            <input
              {...control}
              type="password"
              autoComplete="current-password"
              value={values.password}
              onChange={(event) => {
                setValue('password', event.target.value);
              }}
            />
          )}
        </FormField>
        <button type="submit" className="button" disabled={signIn.isPending}>
          {signIn.isPending ? t('account.login.submitting') : t('account.login.submit')}
        </button>
      </form>
      <ExternalSignInButtons />
      <p>
        <Link to="/account/forgot-password">{t('account.forgot.title')}</Link>
      </p>
      <p>
        {t('account.login.noAccount')}{' '}
        <Link to="/account/register">{t('account.register.title')}</Link>
      </p>
    </>
  );
}
