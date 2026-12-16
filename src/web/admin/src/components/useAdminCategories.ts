import { getAdminCategories } from '@storefront/shared';
import { useQuery } from '@tanstack/react-query';

// The first part is "admin", so signing out removes this list with everything else loaded for the administrator.
export const ADMIN_CATEGORIES_KEY = ['admin', 'categories'] as const;

/** Every category, the inactive ones too. Always the API's answer: the versions in it must be current. */
export function useAdminCategories(options: { refetchInBackground?: boolean } = {}) {
  const refetchInBackground = options.refetchInBackground ?? true;
  return useQuery({
    queryKey: ADMIN_CATEGORIES_KEY,
    queryFn: ({ signal }) => getAdminCategories(signal),
    refetchOnWindowFocus: refetchInBackground,
    refetchOnReconnect: refetchInBackground,
  });
}
