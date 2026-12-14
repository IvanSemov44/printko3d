import { zodResolver } from '@hookform/resolvers/zod';
import { useState, type SyntheticEvent } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { FormField } from '../../components/FormField';
import { formMessages, type MessageKey } from '../../i18n';
import { PageMeta } from '../seo/PageMeta';
import { useT } from '../store-settings/useStoreSettings';
import { passwordFailure, registerSignInFailure } from './accountErrors';
import { PASSWORD_MIN_LENGTH, registrationSchema } from './accountValidation';
import { ExternalSignInButtons } from './ExternalSignInButtons';
import { useRegister } from './useAccountMutations';

const { read } = formMessages;

/**
 * `/account/register`. Makes an account (decision 0039). The answer is the same for an address that already has one, so the
 * page tries to sign the buyer in with what was typed: it works for a new account, and for an old one only with its password.
 */
export function RegisterPage() {
  const t = useT();
  // The errors of the fields stay until the next try, as the buyer types (decision 0040).
  const {
    register: field,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(registrationSchema),
    defaultValues: { name: '', email: '', password: '' },
    reValidateMode: 'onSubmit',
  });
  // Set when the account is accepted but the buyer is not signed in; `failure` when that was not a refused password.
  const [accepted, setAccepted] = useState<{ failure: MessageKey | null } | null>(null);
  const register = useRegister();
  const navigate = useNavigate();

  const send = handleSubmit((input) => {
    register.mutate(input, {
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
    });
  });

  function submit(event: SyntheticEvent<HTMLFormElement>) {
    // One message for one try: the error of the server from the try before goes away.
    register.reset();
    void send(event);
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

  const nameError = read(errors.name);
  const emailError = read(errors.email);
  const passwordError = read(errors.password);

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
          error={nameError === undefined ? undefined : t(nameError)}
        >
          {(control) => <input {...control} {...field('name')} type="text" autoComplete="name" />}
        </FormField>
        <FormField
          id="register-email"
          name="email"
          label={t('account.email')}
          error={emailError === undefined ? undefined : t(emailError)}
        >
          {(control) => (
            <input {...control} {...field('email')} type="email" autoComplete="email" />
          )}
        </FormField>
        <FormField
          id="register-password"
          name="password"
          label={t('account.password')}
          hint={t('account.passwordHint', { count: PASSWORD_MIN_LENGTH })}
          error={passwordError === undefined ? undefined : t(passwordError)}
        >
          {(control) => (
            <input
              {...control}
              {...field('password')}
              type="password"
              autoComplete="new-password"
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
