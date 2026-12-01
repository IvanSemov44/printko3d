import { Navigate } from 'react-router';
import { LoadingStatus } from '../../components/LoadingStatus';
import { PageMeta } from '../seo/PageMeta';
import { useT } from '../store-settings/useStoreSettings';
import { Profile } from './Profile';
import { useCustomer } from './useCustomer';

/** `/account`. The profile of the signed-in buyer (decision 0039). Without a session the buyer goes to the sign-in. */
export function AccountPage() {
  const t = useT();
  const { data, isPending, isError } = useCustomer();

  if (isPending) {
    return <LoadingStatus />;
  }
  if (isError) {
    return <p role="alert">{t('account.error.generic')}</p>;
  }
  if (data === null) {
    return <Navigate to="/account/login" replace />;
  }
  return (
    <>
      <PageMeta pageTitle={t('account.title')} noindex />
      <h1>{t('account.title')}</h1>
      <Profile customer={data} />
    </>
  );
}
