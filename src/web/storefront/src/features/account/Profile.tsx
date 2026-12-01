import { logoutCustomer, type Customer } from '@storefront/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router';
import { CART_KEY } from '../../components/cartKeys';
import { useT } from '../store-settings/useStoreSettings';
import { ExternalConnections } from './ExternalConnections';
import { PasswordForm } from './PasswordForm';
import { ResendConfirmation } from './ResendConfirmation';
import { CUSTOMER_KEY } from './useCustomer';

export function Profile({ customer }: { customer: Customer }) {
  const t = useT();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const signedOut = useRef(false);
  const signOut = useMutation({
    mutationFn: () => logoutCustomer(),
    onSettled: () => {
      // The buyer is out also when the server could not be told: the cookie is the server's, and it ends on its own.
      signedOut.current = true;
      void navigate('/');
      void queryClient.invalidateQueries({ queryKey: CART_KEY });
    },
  });

  // The known buyer is cleared when this page is gone: cleared sooner, the page would send the visitor to the sign-in
  // instead of the home page.
  useEffect(
    () => () => {
      if (signedOut.current) {
        queryClient.setQueryData(CUSTOMER_KEY, null);
      }
    },
    [queryClient],
  );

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
