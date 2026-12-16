import { externalLinkAddress, getExternalProviders, prepareExternalLink } from '@storefront/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { navigateAway } from './navigateAway';

/**
 * The social providers that are turned on in this environment (decision 0039). While the answer is not known, and when it cannot be
 * had, there are none: the page then has no buttons, and the sign-in with a password still works.
 */
export function useExternalProviders(): readonly string[] {
  const { data } = useQuery({
    queryKey: ['external-providers'],
    queryFn: ({ signal }) => getExternalProviders(signal),
    staleTime: 10 * 60_000,
    retry: false,
  });
  return data ?? [];
}

/**
 * Connects a provider to the signed-in account: asks the server first, for a short cookie that proves the buyer wanted
 * it, and then leaves for the provider.
 */
export function useConnectProvider() {
  return useMutation({
    mutationFn: (provider: string) => prepareExternalLink(provider),
    onSuccess: (_, provider) => {
      navigateAway(externalLinkAddress(provider));
    },
  });
}
