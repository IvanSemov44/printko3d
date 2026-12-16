import { ApiError } from '@storefront/shared';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { t } from '../../i18n';
import { useAdminCategories } from '../../components/useAdminCategories';
import { useStoreMoney } from '../../components/useStoreMoney';
import { ImagesSection } from './ImagesSection';
import { ProductForm } from './ProductForm';
import { ProductStatusSection } from './ProductStatusSection';
import { useAdminProduct } from './useProducts';
import { VariantsSection } from './VariantsSection';

/** Creates a product, or edits the one in the address (`/products/:id`) with its status and variants. */
export function ProductFormPage() {
  const { id } = useParams();
  // No refetch in the background: the form keeps the version it was loaded with until the administrator reloads.
  const categories = useAdminCategories({ refetchInBackground: false });
  const product = useAdminProduct(id);
  const money = useStoreMoney();
  // Raised by "Reload": the form starts again with what the server has now.
  const [generation, setGeneration] = useState(0);

  const loading =
    categories.isPending || money.isPending || (id !== undefined && product.isPending);
  if (loading && !categories.isError && !money.isError && !product.isError) {
    return <p role="status">{t('products.loading')}</p>;
  }
  if (product.error instanceof ApiError && product.error.status === 404) {
    return (
      <>
        <p role="alert" className="form-error">
          {t('products.error.notFound')}
        </p>
        <Link to="/products">{t('products.backToList')}</Link>
      </>
    );
  }
  if (categories.isError || money.isError || product.isError || !categories.data || !money.data) {
    return (
      <>
        <p role="alert" className="form-error">
          {t('products.error.loadFailed')}
        </p>
        <button
          type="button"
          onClick={() => {
            void categories.refetch();
            void money.refetch();
            void product.refetch();
          }}
        >
          {t('auth.retry')}
        </button>
      </>
    );
  }

  const current = id === undefined ? undefined : product.data;
  const reload = () => {
    void product.refetch().then(() => {
      setGeneration((value) => value + 1);
    });
  };

  return (
    <>
      <ProductForm
        key={`${id ?? 'new'}:${String(generation)}`}
        product={current}
        categories={categories.data}
        onReload={reload}
      />
      {current ? (
        <>
          <ProductStatusSection product={current} onReload={reload} />
          <VariantsSection product={current} money={money.data} />
          <ImagesSection product={current} />
        </>
      ) : null}
    </>
  );
}
