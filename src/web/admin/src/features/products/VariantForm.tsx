import { zodResolver } from '@hookform/resolvers/zod';
import {
  currencyFractionDigits,
  formatMoneyInput,
  FormField,
  type AdminProduct,
  type AdminVariant,
  type StoreMoneySettings,
} from '@storefront/shared';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { message, t } from '../../i18n';
import { useVariantSubmit } from './useVariantSubmit';
import {
  ATTRIBUTE_NAME_MAX_LENGTH,
  SKU_MAX_LENGTH,
  VARIANT_NAME_MAX_LENGTH,
  formatAttributes,
  variantSchema,
} from './variantValidation';

export interface VariantFormProps {
  product: AdminProduct;
  /** The variant to edit, or undefined for a new one. */
  variant: AdminVariant | undefined;
  money: StoreMoneySettings;
  /** Where a new variant goes: after the last one. */
  nextSortOrder: number;
  onDone: () => void;
}

/** Adds a variant, or edits one. Prices are typed in the main unit of the shop currency and sent in the smallest one. */
export function VariantForm({ product, variant, money, nextSortOrder, onDone }: VariantFormProps) {
  const fractionDigits = currencyFractionDigits(money.currency, money.locale);
  const isInStock = product.fulfilmentType === 'InStock';

  // The error of the field stays until the next try, as the administrator types (decision 0040).
  const {
    register,
    handleSubmit,
    setError,
    setFocus,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(
      variantSchema({ fulfilmentType: product.fulfilmentType, fractionDigits }),
    ),
    defaultValues: {
      sku: variant?.sku ?? '',
      name: variant?.name ?? '',
      price: variant ? formatMoneyInput(variant.price, fractionDigits) : '',
      compareAtPrice:
        variant?.compareAtPrice != null
          ? formatMoneyInput(variant.compareAtPrice, fractionDigits)
          : '',
      weightGrams: String(variant?.weightGrams ?? 0),
      stockQuantity: variant?.stockQuantity == null ? '' : String(variant.stockQuantity),
      attributes: variant ? formatAttributes(variant.attributes) : '',
    },
    reValidateMode: 'onSubmit',
  });
  const { onSubmit, formError, isPending } = useVariantSubmit({
    productId: product.id,
    variant,
    nextSortOrder,
    onDone,
    handleSubmit,
    setError,
  });

  // The form opens with the focus on its first field.
  useEffect(() => {
    setFocus('sku');
  }, [setFocus]);

  return (
    <form onSubmit={onSubmit} noValidate aria-labelledby="variant-form-title" className="section">
      <h3 id="variant-form-title">
        {variant ? t('variants.editTitle', { name: variant.name }) : t('variants.newTitle')}
      </h3>

      {formError ? (
        <p role="alert" className="form-error">
          {t(formError)}
        </p>
      ) : null}

      <FormField
        id="variant-sku"
        name="sku"
        label={t('variants.form.sku')}
        hint={t('variants.form.skuHint')}
        error={message(errors.sku)}
      >
        {(control) => (
          <input
            {...control}
            {...register('sku')}
            type="text"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={SKU_MAX_LENGTH + 20}
          />
        )}
      </FormField>

      <FormField
        id="variant-name"
        name="name"
        label={t('variants.form.name')}
        error={message(errors.name)}
      >
        {(control) => (
          <input
            {...control}
            {...register('name')}
            type="text"
            autoComplete="off"
            maxLength={VARIANT_NAME_MAX_LENGTH + 50}
          />
        )}
      </FormField>

      <FormField
        id="variant-price"
        name="price"
        label={t('variants.form.price', { currency: money.currency })}
        hint={t('variants.form.priceHint')}
        error={message(errors.price)}
      >
        {(control) => (
          <input
            {...control}
            {...register('price')}
            type="text"
            inputMode="decimal"
            autoComplete="off"
          />
        )}
      </FormField>

      <FormField
        id="variant-compare-at-price"
        name="compareAtPrice"
        label={t('variants.form.compareAtPrice', { currency: money.currency })}
        hint={t('variants.form.compareAtPriceHint')}
        error={message(errors.compareAtPrice)}
      >
        {(control) => (
          <input
            {...control}
            {...register('compareAtPrice')}
            type="text"
            inputMode="decimal"
            autoComplete="off"
          />
        )}
      </FormField>

      <FormField
        id="variant-weight"
        name="weightGrams"
        label={t('variants.form.weightGrams')}
        error={message(errors.weightGrams)}
      >
        {(control) => (
          <input
            {...control}
            {...register('weightGrams')}
            type="text"
            inputMode="numeric"
            autoComplete="off"
          />
        )}
      </FormField>

      {isInStock ? (
        <FormField
          id="variant-stock"
          name="stockQuantity"
          label={t('variants.form.stockQuantity')}
          error={message(errors.stockQuantity)}
        >
          {(control) => (
            <input
              {...control}
              {...register('stockQuantity')}
              type="text"
              inputMode="numeric"
              autoComplete="off"
            />
          )}
        </FormField>
      ) : null}

      <FormField
        id="variant-attributes"
        name="attributes"
        label={t('variants.form.attributes')}
        hint={t('variants.form.attributesHint')}
        error={message(errors.attributes)}
      >
        {(control) => (
          <textarea
            {...control}
            {...register('attributes')}
            rows={4}
            spellCheck={false}
            maxLength={10 * (ATTRIBUTE_NAME_MAX_LENGTH + 120)}
          />
        )}
      </FormField>

      <div className="form-actions">
        <button type="submit" disabled={isPending}>
          {isPending ? t('variants.form.saving') : t('variants.form.save')}
        </button>
        <button type="button" className="secondary" onClick={onDone}>
          {t('variants.form.cancel')}
        </button>
      </div>
    </form>
  );
}
