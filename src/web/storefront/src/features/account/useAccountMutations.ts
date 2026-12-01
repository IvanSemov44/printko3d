import {
  changeCustomerPassword,
  logoutCustomer,
  resendCustomerConfirmation,
} from '@storefront/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router';
import { CART_KEY } from '../../components/cartKeys';
import { CUSTOMER_KEY } from './useCustomer';

export function useChangePassword() {
  return useMutation({
    mutationFn: (input: { currentPassword: string; newPassword: string }) =>
      changeCustomerPassword(input),
  });
}

export function useResendConfirmation() {
  return useMutation({ mutationFn: () => resendCustomerConfirmation() });
}

/** Signs the buyer out and opens the home page. It belongs to the profile: the buyer is forgotten when that is gone. */
export function useSignOut() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const signedOut = useRef(false);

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

  return useMutation({
    mutationFn: () => logoutCustomer(),
    onSettled: () => {
      // The buyer is out also when the server could not be told: the cookie is the server's, and it ends on its own.
      signedOut.current = true;
      void navigate('/');
      void queryClient.invalidateQueries({ queryKey: CART_KEY });
    },
  });
}
