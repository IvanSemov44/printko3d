import { ApiError } from '@storefront/shared';
import type { MessageKey } from '../../i18n';

/** The text for a refused sign-in. A wrong email, a wrong password and a locked account look the same on purpose (decision 0039). */
export function loginFailure(error: unknown): MessageKey {
  if (!(error instanceof ApiError)) {
    return 'account.error.generic';
  }
  if (error.status === 401) {
    return 'account.login.error.invalid';
  }
  return error.status === 429 ? 'account.error.tooMany' : 'account.error.generic';
}

const EXTERNAL_ERRORS: Readonly<Record<string, MessageKey>> = {
  external_failed: 'account.external.error.external_failed',
  account_exists: 'account.external.error.account_exists',
  email_not_verified: 'account.external.error.email_not_verified',
  already_linked: 'account.external.error.already_linked',
};

/** The text for the `error` that the shop was sent back to the sign-in with after a social provider. An unknown reason shows nothing. */
export function externalSignInError(code: string | null): MessageKey | undefined {
  return code === null ? undefined : EXTERNAL_ERRORS[code];
}

/** Whether the `error` says the sign-in through a provider failed. `account_exists` does not: it says what to do next. */
export function isExternalSignInFailure(code: string | null): boolean {
  return code !== null && code !== 'account_exists' && code in EXTERNAL_ERRORS;
}

/** The text for a sign-in that failed right after a registration for another reason than a refused password. */
export function registerSignInFailure(error: unknown): MessageKey {
  return error instanceof ApiError && error.status === 429
    ? 'account.error.tooMany'
    : 'account.register.signInFailed';
}

/** The text for a refused registration or a refused new password. */
export function passwordFailure(error: unknown): MessageKey {
  if (!(error instanceof ApiError)) {
    return 'account.error.generic';
  }
  if (error.status === 429) {
    return 'account.error.tooMany';
  }
  if (error.code === 'account.current_password_wrong') {
    return 'account.error.currentPasswordWrong';
  }
  if (error.code === 'validation.failed') {
    return error.fields.includes('email')
      ? 'account.error.emailInvalid'
      : 'account.error.passwordRejected';
  }
  return 'account.error.generic';
}
