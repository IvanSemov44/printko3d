import { findOrder, findOrderByToken, type Order } from '@storefront/shared';
import { useMutation, useQuery } from '@tanstack/react-query';

/** Finds an order by the number and the email that the buyer typed on "My order". */
export function useFindOrder(onFound: (order: Order) => void) {
  return useMutation({
    mutationFn: ({ number, email }: { number: number; email: string }) => findOrder(number, email),
    onSuccess: onFound,
  });
}

/** The order that the key of the link in an email belongs to. */
export function useOrderByToken(token: string) {
  return useQuery({
    queryKey: ['my-order', 'token', token],
    queryFn: ({ signal }) => findOrderByToken(token, signal),
    retry: false,
    // The key is a secret in an address: the answer is not kept for a later visit.
    gcTime: 0,
  });
}
