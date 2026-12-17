import { ApiError } from '@storefront/shared';
import { useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router';
import { PageMeta } from '../seo/PageMeta';
import { useT } from '../store-settings/useStoreSettings';
import { useConfirmEmail } from './useAccountMutations';

/**
 * `/account/confirm-email?email=…&token=…`. The link of the confirmation email (decision 0039). The page sends the two values in a
 * body, once, as soon as it opens. The page is kept out of search results.
 */
export function ConfirmEmailPage() {
  const t = useT();
  const [params] = useSearchParams();
  const email = params.get('email') ?? '';
  const token = params.get('token') ?? '';
  const started = useRef(false);
  const confirm = useConfirmEmail(email, token);
  const { mutate } = confirm;
  const hasLink = email !== '' && token !== '';

  useEffect(() => {
    if (hasLink && !started.current) {
      started.current = true;
      mutate();
    }
  }, [hasLink, mutate]);

  return (
    <>
      <PageMeta pageTitle={t('account.confirm.title')} noindex />
      <h1>{t('account.confirm.title')}</h1>
      {confirm.isSuccess && (
        <>
          <p role="status">{t('account.confirm.done')}</p>
          <Link className="button" to="/account">
            {t('account.title')}
          </Link>
        </>
      )}
      {(confirm.isError || !hasLink) && (
        <p role="alert">
          {confirm.error instanceof ApiError && confirm.error.status !== 422
            ? t('account.error.generic')
            : t('account.confirm.invalid')}
        </p>
      )}
      {(confirm.isIdle || confirm.isPending) && hasLink && (
        <p role="status">{t('account.confirm.working')}</p>
      )}
    </>
  );
}
