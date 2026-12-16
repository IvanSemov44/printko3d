import { zodResolver } from '@hookform/resolvers/zod';
import { FormField, type AdminCategory, type AdminProduct } from '@storefront/shared';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Link } from 'react-router';
import { StatusBadge } from '../../components/StatusBadge';
import { message, t } from '../../i18n';
import { SLUG_MAX_LENGTH, slugFromName } from '../../components/slug';
import { categoryOptions, isCategoryHidden, stockField } from './productFormFields';
import { FULFILMENT_KEYS, FULFILMENT_TYPES, STATUS_KEYS, STATUS_TONES } from './productLabels';
import {
  NAME_MAX_LENGTH,
  SEO_DESCRIPTION_MAX_LENGTH,
  SEO_TITLE_MAX_LENGTH,
  SHORT_DESCRIPTION_MAX_LENGTH,
  productSchema,
} from './productValidation';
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
  const [categoryId, slug, fulfilmentType] = useWatch({
    control,
    name: ['categoryId', 'slug', 'fulfilmentType'],
  });
  // The slug follows the name only for a new product, and only until the administrator edits it.
  const [slugEdited, setSlugEdited] = useState(isEdit);

  const needsStock = stockVariantIds.length > 0 && fulfilmentType === 'InStock';
  const clearsStock =
    product?.fulfilmentType === 'InStock' &&
    fulfilmentType === 'MadeToOrder' &&
    variants.length > 0;
  const slugChangeBreaksLinks = product?.status === 'Published' && slug !== product.slug;
  const options = categoryOptions(categories);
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

      <FormField
        id="product-category"
        name="categoryId"
        label={t('products.form.category')}
        hint={
          isCategoryHidden(categories, categoryId) ? t('products.form.inactiveCategory') : undefined
        }
        error={message(errors.categoryId)}
      >
        {(control) => (
          <select {...control} {...register('categoryId')}>
            <option value="">{t('products.form.chooseCategory')}</option>
            {options.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        )}
      </FormField>

      <FormField
        id="product-name"
        name="name"
        label={t('products.form.name')}
        error={message(errors.name)}
      >
        {(control) => (
          <input
            {...control}
            {...register('name', {
              onChange: (event: { target: { value: string } }) => {
                if (!slugEdited) {
                  setValue('slug', slugFromName(event.target.value));
                }
              },
            })}
            type="text"
            autoComplete="off"
            maxLength={NAME_MAX_LENGTH + 50}
          />
        )}
      </FormField>

      <FormField
        id="product-slug"
        name="slug"
        label={t('products.form.slug')}
        hint={
          slugChangeBreaksLinks
            ? t('products.form.slugPublishedWarning')
            : isEdit
              ? t('products.form.slugHintEdit')
              : t('products.form.slugHint')
        }
        error={message(errors.slug)}
      >
        {(control) => (
          <input
            {...control}
            {...register('slug', {
              onChange: () => {
                setSlugEdited(true);
              },
            })}
            type="text"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={SLUG_MAX_LENGTH + 50}
          />
        )}
      </FormField>

      <FormField
        id="product-short-description"
        name="shortDescription"
        label={t('products.form.shortDescription')}
        hint={t('products.form.shortDescriptionHint')}
        error={message(errors.shortDescription)}
      >
        {(control) => (
          <textarea
            {...control}
            {...register('shortDescription')}
            rows={2}
            maxLength={SHORT_DESCRIPTION_MAX_LENGTH + 100}
          />
        )}
      </FormField>

      <FormField
        id="product-description"
        name="description"
        label={t('products.form.description')}
        error={message(errors.description)}
      >
        {(control) => <textarea {...control} {...register('description')} rows={6} />}
      </FormField>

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

      <FormField
        id="product-seo-title"
        name="seoTitle"
        label={t('products.form.seoTitle')}
        hint={t('products.form.seoTitleHint')}
        error={message(errors.seoTitle)}
      >
        {(control) => (
          <input
            {...control}
            {...register('seoTitle')}
            type="text"
            autoComplete="off"
            maxLength={SEO_TITLE_MAX_LENGTH + 50}
          />
        )}
      </FormField>

      <FormField
        id="product-seo-description"
        name="seoDescription"
        label={t('products.form.seoDescription')}
        hint={t('products.form.seoDescriptionHint')}
        error={message(errors.seoDescription)}
      >
        {(control) => (
          <textarea
            {...control}
            {...register('seoDescription')}
            rows={3}
            maxLength={SEO_DESCRIPTION_MAX_LENGTH + 100}
          />
        )}
      </FormField>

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
