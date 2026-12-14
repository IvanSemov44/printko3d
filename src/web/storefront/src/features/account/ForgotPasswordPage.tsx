import { zodResolver } from '@hookform/resolvers/zod';
import { requestPasswordReset } from '@storefront/shared';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { FormField } from '../../components/FormField';
import { formMessages } from '../../i18n';
import { PageMeta } from '../seo/PageMeta';
import { useT } from '../store-settings/useStoreSettings';
import { passwordFailure } from './accountErrors';
import { forgotPasswordSchema } from './accountValidation';

const { read } = formMessages;

/**
 * `/account/forgot-password`. Asks for the link for a new password (decision 0039). The answer is the same for an address that has
 * an account and one that has not, so the page never says which it was. The page is kept out of search results.
 */
export function ForgotPasswordPage() {
  const t = useT();
  // The error of the field stays until the next try, as the buyer types (decision 0040).
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
    reValidateMode: 'onSubmit',
  });
  const ask = useMutation({ mutationFn: (email: string) => requestPasswordReset(email) });

  const submit = handleSubmit((input) => {
    ask.mutate(input.email);
  });

  const emailError = read(errors.email);

  return (
    <>
      <PageMeta pageTitle={t('account.forgot.title')} noindex />
      <h1>{t('account.forgot.title')}</h1>
      {ask.isSuccess ? (
        <>
          <p role="status">{t('account.forgot.done')}</p>
          <Link className="button" to="/account/login">
            {t('account.login.title')}
          </Link>
        </>
      ) : (
        <form
          noValidate
          onSubmit={(event) => {
            void submit(event);
          }}
          className="checkout-fields"
        >
          <p>{t('account.forgot.intro')}</p>
          {ask.isError && <p role="alert">{t(passwordFailure(ask.error))}</p>}
          <FormField
            id="forgot-email"
            name="email"
            label={t('account.email')}
            error={emailError === undefined ? undefined : t(emailError)}
          >
            {(control) => (
              <input {...control} {...register('email')} type="email" autoComplete="email" />
            )}
          </FormField>
          <button type="submit" className="button" disabled={ask.isPending}>
            {ask.isPending ? t('account.forgot.sending') : t('account.forgot.submit')}
          </button>
        </form>
      )}
    </>
  );
}
