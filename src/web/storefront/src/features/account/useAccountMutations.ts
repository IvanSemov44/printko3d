import {
  changeCustomerPassword,
  loginCustomer,
  logoutCustomer,
  registerCustomer,
  resendCustomerConfirmation,
  type Customer,
} from '@storefront/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router';
import { CART_KEY } from '../../components/cartKeys';
import { CUSTOMER_KEY } from './useCustomer';

/** What happens when the buyer is signed in. It belongs to the mutation: it happens also when the page is already left. */
function useSignedIn() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  return (customer: Customer) => {
    queryClient.setQueryData(CUSTOMER_KEY, customer);
    // The cart of the account is merged with this one when the buyer signs in, so read it again.
    void queryClient.invalidateQueries({ queryKey: CART_KEY });
    void navigate('/account');
  };
}

export function useSignIn() {
  const signedIn = useSignedIn();
  return useMutation({
    mutationFn: (input: { email: string; password: string }) =>
      loginCustomer(input.email, input.password),
    onSuccess: (customer) => {
      signedIn(customer);
    },
  });
}

/** Makes an account and tries to sign the buyer in. The result is `null` when the sign-in did not work. */
export function useRegister() {
  const signedIn = useSignedIn();
  return useMutation({
    mutationFn: async (input: { email: string; password: string; name: string }) => {
      await registerCustomer(input);
      try {
        return await loginCustomer(input.email, input.password);
      } catch {
        // Not an error: an address that already has an account, with another password, gets the same answer.
        return null;
      }
    },
    onSuccess: (customer) => {
      if (customer !== null) {
        signedIn(customer);
      }
    },
  });
}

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
