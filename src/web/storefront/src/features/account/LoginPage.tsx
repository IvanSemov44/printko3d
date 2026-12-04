import { zodResolver } from '@hookform/resolvers/zod';
import type { SyntheticEvent } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { FormField } from '../../components/FormField';
import { formMessages } from '../../i18n';
import { PageMeta } from '../seo/PageMeta';
import { useT } from '../store-settings/useStoreSettings';
import { externalSignInError, isExternalSignInFailure, loginFailure } from './accountErrors';
import { loginSchema } from './accountValidation';
import { ExternalSignInButtons } from './ExternalSignInButtons';
import { useSignIn } from './useAccountMutations';

const { read } = formMessages;

/** `/account/login`. Signs the buyer in with an email and a password (decision 0039). The page is kept out of search results. */
export function LoginPage() {
  const t = useT();
  // The errors of the fields stay until the next try, as the buyer types (decision 0040).
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
    reValidateMode: 'onSubmit',
  });
  // A sign-in through a provider that did not work sends the buyer back here with the reason in the address.
  const [params, setParams] = useSearchParams();
  const providerError = externalSignInError(params.get('error'));
  const signIn = useSignIn();
  const navigate = useNavigate();

  const send = handleSubmit((input) => {
    signIn.mutate(input, {
      // Called only while this page is shown: a buyer who has gone elsewhere stays there.
      onSuccess: () => {
        void navigate('/account');
      },
    });
  });

  function submit(event: SyntheticEvent<HTMLFormElement>) {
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
    void send(event);
  }

  const emailError = read(errors.email);
  const passwordError = read(errors.password);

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
          error={emailError === undefined ? undefined : t(emailError)}
        >
          {(control) => (
            <input {...control} {...register('email')} type="email" autoComplete="email" />
          )}
        </FormField>
        <FormField
          id="login-password"
          name="password"
          label={t('account.password')}
          error={passwordError === undefined ? undefined : t(passwordError)}
        >
          {(control) => (
            <input
              {...control}
              {...register('password')}
              type="password"
              autoComplete="current-password"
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
