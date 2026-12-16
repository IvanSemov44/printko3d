import { FormField, type AdminProduct, type ProductInput } from '@storefront/shared';
import { useWatch, type Control, type FieldErrors, type UseFormRegister } from 'react-hook-form';
import { message, t } from '../../i18n';
import { stockField } from './productFormFields';
import { FULFILMENT_KEYS, FULFILMENT_TYPES } from './productLabels';
import type { ProductFormValues } from './productValidation';

interface ProductFulfilmentFieldsProps {
  /** The product being edited, or undefined for a new one. */
  product: AdminProduct | undefined;
  /** The variants whose stock the form asks for when the product becomes in-stock. */
  stockVariantIds: readonly string[];
  register: UseFormRegister<ProductFormValues>;
  errors: FieldErrors<ProductFormValues>;
  control: Control<ProductFormValues, unknown, ProductInput>;
}

/** How the product is fulfilled: from stock, with the stock of each variant, or made to order, with its lead time. */
export function ProductFulfilmentFields({
  product,
  stockVariantIds,
  register,
  errors,
  control,
}: ProductFulfilmentFieldsProps) {
  const variants = product?.variants ?? [];
  const fulfilmentType = useWatch({ control, name: 'fulfilmentType' });
  const needsStock = stockVariantIds.length > 0 && fulfilmentType === 'InStock';
  const clearsStock =
    product?.fulfilmentType === 'InStock' &&
    fulfilmentType === 'MadeToOrder' &&
    variants.length > 0;

  return (
    <>
      <FormField
        id="product-fulfilment"
        name="fulfilmentType"
        label={t('products.form.fulfilmentType')}
        hint={
          needsStock
            ? t('products.form.toInStockHint')
            : clearsStock
              ? t('products.form.toMadeToOrderHint')
              : undefined
        }
        error={message(errors.fulfilmentType)}
      >
        {(control) => (
          <select {...control} {...register('fulfilmentType')}>
            {FULFILMENT_TYPES.map((type) => (
              <option key={type} value={type}>
                {type === 'InStock'
                  ? t('products.form.fulfilmentInStock')
                  : t('products.form.fulfilmentMadeToOrder')}
              </option>
            ))}
          </select>
        )}
      </FormField>
      <p className="visually-hidden">{t(FULFILMENT_KEYS[fulfilmentType])}</p>

      {fulfilmentType === 'MadeToOrder' ? (
        <FormField
          id="product-lead-time"
          name="leadTimeDays"
          label={t('products.form.leadTimeDays')}
          hint={t('products.form.leadTimeHint')}
          error={message(errors.leadTimeDays)}
        >
          {(control) => (
            <input
              {...control}
              {...register('leadTimeDays')}
              type="text"
              inputMode="numeric"
              autoComplete="off"
            />
          )}
        </FormField>
      ) : null}

      {needsStock
        ? variants.map((variant) => (
            <FormField
              key={variant.id}
              id={`product-variant-stock-${variant.id}`}
              name={stockField(variant.id)}
              label={t('products.form.variantStock', { name: variant.name })}
              error={message(errors.variantStock?.[variant.id])}
            >
              {(control) => (
                <input
                  {...control}
                  {...register(stockField(variant.id))}
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                />
              )}
            </FormField>
          ))
        : null}
    </>
  );
}
