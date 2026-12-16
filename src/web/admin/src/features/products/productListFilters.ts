import type { ProductStatus } from '@storefront/shared';
import { PRODUCT_STATUSES } from './productLabels';
import { parseWholeNumber } from './productValidation';

export const SEARCH_MAX_LENGTH = 100;

export interface Filters {
  status: ProductStatus | undefined;
  categoryId: string;
  search: string;
  page: number;
}

/** The filters live in the address, so a reload, the back button and a copied link keep them. Bad values are ignored. */
export function readFilters(params: URLSearchParams): Filters {
  const status = PRODUCT_STATUSES.find((item) => item === params.get('status'));
  const page = parseWholeNumber(params.get('page') ?? '');
  return {
    status,
    categoryId: params.get('categoryId') ?? '',
    search: (params.get('search') ?? '').slice(0, SEARCH_MAX_LENGTH),
    page: page === null || page < 1 ? 1 : page,
  };
}

export function writeFilters(filters: Filters): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.status) {
    params.set('status', filters.status);
  }
  if (filters.categoryId !== '') {
    params.set('categoryId', filters.categoryId);
  }
  if (filters.search !== '') {
    params.set('search', filters.search);
  }
  if (filters.page > 1) {
    params.set('page', String(filters.page));
  }
  return params;
}

/** Whether any filter narrows the list; the page does not count. */
export function hasFilters(filters: Filters): boolean {
  return filters.status !== undefined || filters.categoryId !== '' || filters.search !== '';
}
