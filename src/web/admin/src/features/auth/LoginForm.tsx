import { zodResolver } from '@hookform/resolvers/zod';
import { ApiError } from '@storefront/shared';
import { useForm } from 'react-hook-form';
import { FormField } from '../../components/FormField';
import { formMessages, t, type MessageKey } from '../../i18n';
import { loginSchema } from './loginValidation';
import { useLogin } from './useAdminSession';

const { read } = formMessages;

/** The same text for a wrong email, a wrong password and a locked account: the API does not say which. */
function messageFor(error: Error): MessageKey {
  if (error instanceof ApiError) {
    if (error.status === 401) {
      return 'auth.error.invalid';
    }
    if (error.status === 429) {
      return 'auth.error.tooMany';
    }
  }
  return 'auth.error.unavailable';
}

export function LoginForm() {
  const login = useLogin();
  // The error of the field stays until the next try, as the administrator types (decision 0040).
  const {
    register,
    handleSubmit,
    resetField,
    setFocus,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
    reValidateMode: 'onSubmit',
  });

  const submit = handleSubmit((values) => {
    login.mutate(values, {
      onError: () => {
        // Do not keep the wrong password in the page.
        resetField('password');
        setFocus('password');
      },
    });
  });

  const emailError = read(errors.email);
  const passwordError = read(errors.password);

  return (
    <form
      onSubmit={(event) => {
        void submit(event);
      }}
      noValidate
      aria-labelledby="login-title"
    >
      <h2 id="login-title">{t('auth.title')}</h2>
      {login.error ? (
        <p role="alert" className="form-error">
          {t(messageFor(login.error))}
        </p>
      ) : null}
      <FormField
        id="login-email"
        name="email"
        label={t('auth.email')}
        error={emailError === undefined ? undefined : t(emailError)}
      >
        {(control) => (
          <input {...control} {...register('email')} type="email" autoComplete="username" />
        )}
      </FormField>
      <FormField
        id="login-password"
        name="password"
        label={t('auth.password')}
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
      <button type="submit" disabled={login.isPending}>
        {login.isPending ? t('auth.submitting') : t('auth.submit')}
      </button>
    </form>
  );
}
