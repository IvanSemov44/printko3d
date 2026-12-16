import type { AdminCategory } from '@storefront/shared';
import { t } from '../../i18n';
import { PRODUCT_STATUSES, STATUS_KEYS } from './productLabels';
import { SEARCH_MAX_LENGTH, hasFilters, type Filters } from './productListFilters';

interface ProductFiltersProps {
  filters: Filters;
  categories: readonly AdminCategory[];
  /** Changes some filters; the page goes back to the first one. */
  onChange: (changes: Partial<Filters>) => void;
  /** Takes every filter away. */
  onClear: () => void;
}

/** The bar above the list of products: status, category, a search by name, and "Clear". */
export function ProductFilters({ filters, categories, onChange, onClear }: ProductFiltersProps) {
  return (
    <div className="filters" role="group" aria-label={t('products.filters.label')}>
      <div className="field">
        <label htmlFor="filter-status">{t('products.filters.status')}</label>
        <select
          id="filter-status"
          value={filters.status ?? ''}
          onChange={(event) => {
            onChange({ status: PRODUCT_STATUSES.find((item) => item === event.target.value) });
          }}
        >
          <option value="">{t('products.filters.allStatuses')}</option>
          {PRODUCT_STATUSES.map((status) => (
            <option key={status} value={status}>
              {t(STATUS_KEYS[status])}
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <label htmlFor="filter-category">{t('products.filters.category')}</label>
        <select
          id="filter-category"
          value={filters.categoryId}
          onChange={(event) => {
            onChange({ categoryId: event.target.value });
          }}
        >
          <option value="">{t('products.filters.allCategories')}</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
      </div>

      {/* The key starts the form again when the search in the address changes, for example after "Clear". */}
      <form
        key={filters.search}
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          const input = event.currentTarget.elements.namedItem('search');
          onChange({ search: input instanceof HTMLInputElement ? input.value.trim() : '' });
        }}
      >
        <div className="field">
          <label htmlFor="filter-search">{t('products.filters.search')}</label>
          <input
            id="filter-search"
            name="search"
            type="search"
            autoComplete="off"
            maxLength={SEARCH_MAX_LENGTH}
            defaultValue={filters.search}
          />
        </div>
        <button type="submit">{t('products.filters.searchButton')}</button>
      </form>

      {hasFilters(filters) ? (
        <button type="button" className="secondary" onClick={onClear}>
          {t('products.filters.clear')}
        </button>
      ) : null}
    </div>
  );
}
