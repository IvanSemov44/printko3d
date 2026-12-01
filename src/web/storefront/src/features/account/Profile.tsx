import type { Customer } from '@storefront/shared';
import { Link } from 'react-router';
import { useT } from '../store-settings/useStoreSettings';
import { ExternalConnections } from './ExternalConnections';
import { PasswordForm } from './PasswordForm';
import { ResendConfirmation } from './ResendConfirmation';
import { useSignOut } from './useAccountMutations';

export function Profile({ customer }: { customer: Customer }) {
  const t = useT();
  const signOut = useSignOut();

  return (
    <>
      <p>
        {t('account.signedInAs')} <strong>{customer.displayName}</strong> ({customer.email})
      </p>
      {!customer.emailConfirmed && <ResendConfirmation />}
      <p>
        <Link to="/account/orders">{t('account.orders.link')}</Link>
      </p>
      <ExternalConnections customer={customer} />
      {customer.hasPassword ? <PasswordForm /> : <p>{t('account.noPassword')}</p>}
      <button
        type="button"
        className="button button-secondary"
        disabled={signOut.isPending}
        onClick={() => {
          signOut.mutate();
        }}
      >
        {t('account.logout')}
      </button>
    </>
  );
}
