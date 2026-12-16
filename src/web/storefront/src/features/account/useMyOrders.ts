import { getMyOrder, getMyOrders } from '@storefront/shared';
import { useQuery } from '@tanstack/react-query';
import { CUSTOMER_KEY } from './useCustomer';

/** How many orders a page of the history shows. The server allows at most 100. */
const ORDERS_PAGE_SIZE = 10;

/**
 * One page of the orders of the signed-in buyer, the newest first. The key is under `CUSTOMER_KEY`, so the orders are
 * forgotten when the buyer signs in or out.
 */
export function useMyOrders(page: number) {
  return useQuery({
    queryKey: [...CUSTOMER_KEY, 'orders', page],
    queryFn: ({ signal }) => getMyOrders({ page, pageSize: ORDERS_PAGE_SIZE }, signal),
    retry: false,
  });
}

/** One order of the signed-in buyer, or nothing to ask for when the number in the address is not a number. */
export function useMyOrder(number: number | null) {
  return useQuery({
    queryKey: [...CUSTOMER_KEY, 'order', number],
    queryFn: ({ signal }) => getMyOrder(number ?? 0, signal),
    enabled: number !== null,
    retry: false,
  });
}
