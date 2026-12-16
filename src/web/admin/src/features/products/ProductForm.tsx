import { zodResolver } from '@hookform/resolvers/zod';
import type { AdminCategory, AdminProduct } from '@storefront/shared';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { StatusBadge } from '../../components/StatusBadge';
import { t } from '../../i18n';
import { ProductFulfilmentFields } from './ProductFulfilmentFields';
import { ProductMainFields } from './ProductMainFields';
import { ProductSeoFields } from './ProductSeoFields';
import { STATUS_KEYS, STATUS_TONES } from './productLabels';
import { productSchema } from './productValidation';
import { useProductSubmit } from './useProductSubmit';

export interface ProductFormProps {
  product: AdminProduct | undefined;
  categories: readonly AdminCategory[];
  onReload: () => void;
}

/** The form of the main data of a product: a new one, or the one being edited. */
export function ProductForm({ product, categories, onReload }: ProductFormProps) {
  const isEdit = product !== undefined;
  const variants = product?.variants ?? [];
  // A made-to-order product has no stock, so when it becomes in-stock the stock of every variant must be given.
  const stockVariantIds =
    product?.fulfilmentType === 'MadeToOrder' ? variants.map((variant) => variant.id) : [];
  // The error of the field stays until the next try, as the administrator types (decision 0040). The focus goes to the first
  // invalid field on the screen (focusFirstInvalid), not by the order the fields were registered in.
  const {
    register,
    handleSubmit,
    setValue,
    setError,
    setFocus,
    control,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(productSchema(stockVariantIds)),
    defaultValues: {
      categoryId: product?.categoryId ?? '',
      name: product?.name ?? '',
      slug: product?.slug ?? '',
      shortDescription: product?.shortDescription ?? '',
      description: product?.description ?? '',
      fulfilmentType: product?.fulfilmentType ?? 'InStock',
      leadTimeDays:
        product?.leadTimeDays === null || product === undefined ? '' : String(product.leadTimeDays),
      // Must stay an object with every id: see stockField.
      variantStock: Object.fromEntries(stockVariantIds.map((id) => [id, ''])),
      seoTitle: product?.seoTitle ?? '',
      seoDescription: product?.seoDescription ?? '',
    },
    reValidateMode: 'onSubmit',
    shouldFocusError: false,
  });
  const { onSubmit, formError, conflict, isPending } = useProductSubmit({
    product,
    stockVariantIds,
    handleSubmit,
    setError,
    setFocus,
  });

  return (
    <form onSubmit={onSubmit} noValidate aria-labelledby="product-form-title">
      <h2 id="product-form-title">
        {isEdit ? t('products.editTitle') : t('products.newTitle')}
        {product ? (
          <>
            {' '}
            <StatusBadge tone={STATUS_TONES[product.status]}>
              {t(STATUS_KEYS[product.status])}
            </StatusBadge>
          </>
        ) : null}
      </h2>

      {conflict ? (
        <div role="alert" className="form-error">
          <p>{t('products.error.versionConflict')}</p>
          <button type="button" onClick={onReload}>
            {t('products.reload')}
          </button>
        </div>
      ) : null}
      {formError ? (
        <p role="alert" className="form-error">
          {t(formError)}
        </p>
      ) : null}

      <ProductMainFields
        product={product}
        categories={categories}
        register={register}
        errors={errors}
        control={control}
        setValue={setValue}
      />
      <ProductFulfilmentFields
        product={product}
        stockVariantIds={stockVariantIds}
        register={register}
        errors={errors}
        control={control}
      />
      <ProductSeoFields register={register} errors={errors} />

      <div className="form-actions">
        <button type="submit" disabled={isPending}>
          {isPending ? t('products.form.saving') : t('products.form.save')}
        </button>
        <Link className="button secondary" to="/products">
          {t('products.form.cancel')}
        </Link>
      </div>
    </form>
  );
}
