import { formatMoney, type AdminProductListItem } from '@storefront/shared';
import { Link, useSearchParams } from 'react-router';
import { t } from '../../i18n';
import { useAdminCategories } from '../../components/useAdminCategories';
import { FULFILMENT_KEYS, STATUS_KEYS, STATUS_TONES } from './productLabels';
import { DataTable } from '../../components/DataTable';
import { StatusBadge } from '../../components/StatusBadge';
import { useStoreMoney } from '../../components/useStoreMoney';
import { useAdminProducts } from './useProducts';
import { ProductFilters } from './ProductFilters';
import { hasFilters, readFilters, writeFilters, type Filters } from './productListFilters';

const PAGE_SIZE = 20;

function ProductRow({
  product,
  priceText,
}: {
  product: AdminProductListItem;
  priceText: (minPrice: number) => string;
}) {
  return (
    <tr>
      <th scope="row">
        <strong>{product.name}</strong>
        <br />
        <span className="field-hint">{product.slug}</span>
      </th>
      <td>{product.categoryName}</td>
      <td>
        <StatusBadge tone={STATUS_TONES[product.status]}>
          {t(STATUS_KEYS[product.status])}
        </StatusBadge>
      </td>
      <td>{t(FULFILMENT_KEYS[product.fulfilmentType])}</td>
      <td className="num">{product.variantCount}</td>
      <td className="num">
        {product.minPrice === null ? t('products.table.noPrice') : priceText(product.minPrice)}
      </td>
      <td className="num">
        {product.totalStock === null ? t('products.table.noStock') : product.totalStock}
      </td>
      <td>
        <Link
          className="button secondary row-link"
          to={`/products/${product.id}`}
          aria-label={t('products.edit', { name: product.name })}
        >
          {t('products.editShort')}
        </Link>
      </td>
    </tr>
  );
}

export function ProductListPage() {
  const [params, setParams] = useSearchParams();
  const filters = readFilters(params);
  const products = useAdminProducts({
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.categoryId !== '' ? { categoryId: filters.categoryId } : {}),
    ...(filters.search !== '' ? { search: filters.search } : {}),
    page: filters.page,
    pageSize: PAGE_SIZE,
  });
  const categories = useAdminCategories();
  const money = useStoreMoney();

  /** Any change of a filter goes back to the first page. */
  function change(changes: Partial<Filters>) {
    setParams(writeFilters({ ...filters, page: 1, ...changes }));
  }

  if (products.isPending || money.isPending) {
    return <p role="status">{t('products.loading')}</p>;
  }
  if (products.isError || money.isError) {
    return (
      <>
        <p role="alert" className="form-error">
          {t('products.error.loadFailed')}
        </p>
        <button
          type="button"
          onClick={() => {
            void products.refetch();
            void money.refetch();
          }}
        >
          {t('auth.retry')}
        </button>
      </>
    );
  }

  const page = products.data;
  const priceText = (minPrice: number) =>
    formatMoney(minPrice, money.data.currency, money.data.locale);

  return (
    <>
      <div className="page-header">
        <h2>{t('products.title')}</h2>
        <Link className="button" to="/products/new">
          {t('products.new')}
        </Link>
      </div>

      <ProductFilters
        filters={filters}
        categories={categories.data ?? []}
        onChange={change}
        onClear={() => {
          setParams(new URLSearchParams());
        }}
      />

      {page.items.length === 0 ? (
        <p>{hasFilters(filters) ? t('products.empty') : t('products.emptyAll')}</p>
      ) : (
        <DataTable caption={t('products.table.caption')}>
          <thead>
            <tr>
              <th scope="col">{t('products.table.name')}</th>
              <th scope="col">{t('products.table.category')}</th>
              <th scope="col">{t('products.table.status')}</th>
              <th scope="col">{t('products.table.fulfilment')}</th>
              <th scope="col" className="num">
                {t('products.table.variants')}
              </th>
              <th scope="col" className="num">
                {t('products.table.price')}
              </th>
              <th scope="col" className="num">
                {t('products.table.stock')}
              </th>
              <th scope="col">
                <span className="visually-hidden">{t('products.table.actions')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {page.items.map((product) => (
              <ProductRow key={product.id} product={product} priceText={priceText} />
            ))}
          </tbody>
        </DataTable>
      )}

      {page.totalPages > 1 ? (
        <nav className="pagination" aria-label={t('products.pagination.label')}>
          <button
            type="button"
            className="secondary"
            disabled={filters.page <= 1}
            onClick={() => {
              change({ page: filters.page - 1 });
            }}
          >
            {t('products.pagination.previous')}
          </button>
          <span aria-live="polite">
            {t('products.pagination.status', { page: page.page, pages: page.totalPages })}
          </span>
          <button
            type="button"
            className="secondary"
            disabled={filters.page >= page.totalPages}
            onClick={() => {
              change({ page: filters.page + 1 });
            }}
          >
            {t('products.pagination.next')}
          </button>
        </nav>
      ) : null}
    </>
  );
}
