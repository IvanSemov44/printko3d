import {
  ApiError,
  changeCustomerPassword,
  confirmCustomerEmail,
  getCurrentCustomer,
  loginCustomer,
  logoutCustomer,
  registerCustomer,
  requestPasswordReset,
  resendCustomerConfirmation,
  resetCustomerPassword,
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
 * What a registration ended with: the buyer signed in, or the account accepted without a sign-in. `signInFailed` is
 * true when the sign-in failed for another reason than a refused password, and `error` is then why.
 */
export type RegisterResult =
  | { customer: Customer }
  | { customer: null; signInFailed: false }
  | { customer: null; signInFailed: true; error: unknown };

/** Who the server says is signed in now, or `null` when that cannot be told either. */
async function currentCustomerOrNull(): Promise<Customer | null> {
  try {
    return await getCurrentCustomer();
  } catch {
    return null;
  }
}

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
          return { customer: null, signInFailed: false };
        }
        // The server may have signed the buyer in and the answer got lost, so ask who is signed in now. Another buyer
        // who was signed in before in this tab is not this one.
        const current = await currentCustomerOrNull();
        if (current !== null && current.email.toLowerCase() === input.email.toLowerCase()) {
          return { customer: current };
        }
        return { customer: null, signInFailed: true, error };
      }
    },
    onSuccess: async (result) => {
      if (result.customer !== null) {
        await signedIn(result.customer);
      } else if (result.signInFailed) {
        // Who is signed in is not known for sure, so nothing read for a buyer is kept, and the buyer and the cart
        // are read again.
        forgetCustomerData(queryClient);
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

/** Confirms the address with the two values of the link in the confirmation email. */
export function useConfirmEmail(email: string, token: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => confirmCustomerEmail(email, token),
    onSuccess: () => {
      // A buyer who is signed in has an address that is confirmed now.
      void queryClient.invalidateQueries({ queryKey: CUSTOMER_KEY });
    },
  });
}

/** Asks for the email with the link for a new password. */
export function useRequestPasswordReset() {
  return useMutation({ mutationFn: (email: string) => requestPasswordReset(email) });
}

/** Sets a new password with the two values of the link in the email. */
export function useResetPassword(email: string, token: string) {
  return useMutation({
    mutationFn: (newPassword: string) => resetCustomerPassword({ email, token, newPassword }),
  });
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
