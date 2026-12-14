import { zodResolver } from '@hookform/resolvers/zod';
import { ApiError, resetCustomerPassword } from '@storefront/shared';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router';
import { FormField } from '../../components/FormField';
import { formMessages } from '../../i18n';
import { PageMeta } from '../seo/PageMeta';
import { useT } from '../store-settings/useStoreSettings';
import { passwordFailure } from './accountErrors';
import { PASSWORD_MIN_LENGTH, resetPasswordSchema } from './accountValidation';

const { read } = formMessages;

/**
 * `/account/reset-password?email=…&token=…`. The link of the email for a new password (decision 0039). The link works once. The
 * page does not sign the buyer in: it leads to the sign-in. The page is kept out of search results.
 */
export function ResetPasswordPage() {
  const t = useT();
  const [params] = useSearchParams();
  const email = params.get('email') ?? '';
  const token = params.get('token') ?? '';
  // The error of the field stays until the next try, as the buyer types (decision 0040).
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: '' },
    reValidateMode: 'onSubmit',
  });
  const reset = useMutation({
    mutationFn: (newPassword: string) => resetCustomerPassword({ email, token, newPassword }),
  });

  const submit = handleSubmit((input) => {
    reset.mutate(input.password);
  });

  const linkProblem =
    email === '' ||
    token === '' ||
    (reset.error instanceof ApiError && reset.error.code === 'account.token_invalid');

  const passwordError = read(errors.password);

  return (
    <>
      <PageMeta pageTitle={t('account.reset.title')} noindex />
      <h1>{t('account.reset.title')}</h1>
      {reset.isSuccess ? (
        <>
          <p role="status">{t('account.reset.done')}</p>
          <Link className="button" to="/account/login">
            {t('account.login.title')}
          </Link>
        </>
      ) : linkProblem ? (
        <>
          <p role="alert">{t('account.reset.invalid')}</p>
          <Link className="button" to="/account/forgot-password">
            {t('account.forgot.title')}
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
          {reset.isError && <p role="alert">{t(passwordFailure(reset.error))}</p>}
          <FormField
            id="reset-password"
            name="password"
            label={t('account.password.new')}
            hint={t('account.passwordHint', { count: PASSWORD_MIN_LENGTH })}
            error={passwordError === undefined ? undefined : t(passwordError)}
          >
            {(control) => (
              <input
                {...control}
                type="password"
                autoComplete="new-password"
                {...register('password')}
              />
            )}
          </FormField>
          <button type="submit" className="button" disabled={reset.isPending}>
            {reset.isPending ? t('account.password.saving') : t('account.reset.submit')}
          </button>
        </form>
      )}
    </>
  );
}
