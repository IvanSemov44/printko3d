import {
  ApiError,
  changeCustomerPassword,
  loginCustomer,
  logoutCustomer,
  registerCustomer,
  resendCustomerConfirmation,
  type Customer,
} from '@storefront/shared';
import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router';
import { CART_KEY } from '../../components/cartKeys';
import { CUSTOMER_KEY } from './useCustomer';

/**
 * Forgets what was read for the buyer (the orders and anything else under `CUSTOMER_KEY`), but not the buyer: the next
 * buyer in the same tab would see it while their own answer is on the way.
 */
function forgetCustomerData(queryClient: QueryClient) {
  queryClient.removeQueries({
    queryKey: CUSTOMER_KEY,
    predicate: (query) => query.queryKey.length > CUSTOMER_KEY.length,
  });
}

/**
 * What happens to the cache when the buyer is signed in. It belongs to the mutation: it happens also when the page is
 * already left. Opening the profile belongs to the page, so a buyer who has gone elsewhere stays there.
 */
function useSignedIn() {
  const queryClient = useQueryClient();
  return async (customer: Customer) => {
    // A question about the buyer sent before the sign-in would answer "nobody" later and overwrite the buyer.
    await queryClient.cancelQueries({ queryKey: CUSTOMER_KEY, exact: true });
    forgetCustomerData(queryClient);
    queryClient.setQueryData(CUSTOMER_KEY, customer);
    // The cart of the account is merged with this one when the buyer signs in, so read it again.
    void queryClient.invalidateQueries({ queryKey: CART_KEY });
  };
}

export function useSignIn() {
  const signedIn = useSignedIn();
  return useMutation({
    mutationFn: (input: { email: string; password: string }) =>
      loginCustomer(input.email, input.password),
    onSuccess: (customer) => signedIn(customer),
  });
}

/**
 * What a registration ended with: the buyer signed in, or the account accepted without a sign-in. `signInError` is
 * set when the sign-in failed for another reason than a refused password.
 */
export type RegisterResult = { customer: Customer } | { customer: null; signInError?: unknown };

/** Makes an account and tries to sign the buyer in. */
export function useRegister() {
  const signedIn = useSignedIn();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      email: string;
      password: string;
      name: string;
    }): Promise<RegisterResult> => {
      await registerCustomer(input);
      try {
        return { customer: await loginCustomer(input.email, input.password) };
      } catch (error) {
        // A 401 is not an error: an address that already has an account, with another password, gets the same answer.
        if (error instanceof ApiError && error.status === 401) {
          return { customer: null };
        }
        return { customer: null, signInError: error };
      }
    },
    onSuccess: async (result) => {
      if (result.customer !== null) {
        await signedIn(result.customer);
      } else if (result.signInError !== undefined) {
        // The server may have signed the buyer in and the answer got lost, so ask again.
        void queryClient.invalidateQueries({ queryKey: CUSTOMER_KEY, exact: true });
        void queryClient.invalidateQueries({ queryKey: CART_KEY });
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
      forgetCustomerData(queryClient);
      void navigate('/');
      void queryClient.invalidateQueries({ queryKey: CART_KEY });
    },
  });
}
