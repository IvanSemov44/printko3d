import { zodResolver } from '@hookform/resolvers/zod';
import { ApiError, type AdminCategory, type AdminProduct } from '@storefront/shared';
import { useState } from 'react';
import { useForm, useWatch, type FieldErrors } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router';
import { FormField } from '../../components/FormField';
import { StatusBadge } from '../../components/StatusBadge';
import { formMessages, t, type MessageKey } from '../../i18n';
import { buildCategoryTree } from '../categories/categoryTree';
import { SLUG_MAX_LENGTH, slugFromName } from '../categories/slug';
import { useAdminCategories } from '../categories/useCategories';
import { FULFILMENT_KEYS, FULFILMENT_TYPES, STATUS_KEYS, STATUS_TONES } from './productLabels';
import { ImagesSection } from './ImagesSection';
import { ProductStatusSection } from './ProductStatusSection';
import {
  NAME_MAX_LENGTH,
  SEO_DESCRIPTION_MAX_LENGTH,
  SEO_TITLE_MAX_LENGTH,
  SHORT_DESCRIPTION_MAX_LENGTH,
  productSchema,
  type ProductFormValues,
} from './productValidation';
import { useStoreMoney } from '../../components/useStoreMoney';
import { useAdminProduct, useCreateProduct, useUpdateProduct } from './useProducts';
import { VariantsSection } from './VariantsSection';

const { read, showServerFieldError } = formMessages;

/** The fields above the stock of the variants, in the order of the form (F19). */
const FIELDS_BEFORE_STOCK = [
  'categoryId',
  'name',
  'slug',
  'shortDescription',
  'description',
  'fulfilmentType',
  'leadTimeDays',
] as const;

/** The fields below the stock of the variants, in the order of the form. */
const FIELDS_AFTER_STOCK = ['seoTitle', 'seoDescription'] as const;

/** The errors of the server that belong next to a field. */
const SERVER_FIELD_ERRORS = {
  'product.slug_taken': { status: 409, field: 'slug', message: 'products.error.slugTaken' },
  'product.category_not_found': {
    status: 404,
    field: 'categoryId',
    message: 'products.error.categoryNotFound',
  },
} as const;

/**
 * The field of the stock of a variant, by its id and not by its place, so a typed value stays with its variant when the variants
 * are moved. The default values start `variantStock` as an object with every id, so react-hook-form writes into it; without
 * that object it would make an array for an id that looks like a number (a test covers it).
 */
function stockField(variantId: string) {
  return `variantStock.${variantId}` as const;
}

/** The translated message of a field, or undefined when the field has no error. */
function message(error: { readonly message?: string } | undefined): string | undefined {
  const key = read(error);
  return key === undefined ? undefined : t(key);
}

/** The categories in the order of the tree, a subcategory after its parent and with the parent's name in front. */
function categoryOptions(categories: readonly AdminCategory[]) {
  return buildCategoryTree(categories).flatMap((node) => [
    { id: node.category.id, label: node.category.name },
    ...node.children.map((child) => ({
      id: child.id,
      label: `${node.category.name} / ${child.name}`,
    })),
  ]);
}

/** A product is hidden from the shop when its category, or the parent of its category, is not active. */
function isCategoryHidden(categories: readonly AdminCategory[], categoryId: string): boolean {
  const category = categories.find((item) => item.id === categoryId);
  if (!category) {
    return false;
  }
  const parent = categories.find((item) => item.id === category.parentId);
  return !category.isActive || (parent !== undefined && !parent.isActive);
}

interface FormProps {
  product: AdminProduct | undefined;
  categories: readonly AdminCategory[];
  onReload: () => void;
}

function ProductForm({ product, categories, onReload }: FormProps) {
  const navigate = useNavigate();
  const create = useCreateProduct();
  const update = useUpdateProduct();
  const save = product ? update : create;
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
  const [formError, setFormError] = useState<MessageKey | null>(null);
  const [conflict, setConflict] = useState(false);

  const needsStock = stockVariantIds.length > 0 && fulfilmentType === 'InStock';
  const clearsStock =
    product?.fulfilmentType === 'InStock' &&
    fulfilmentType === 'MadeToOrder' &&
    variants.length > 0;
  const slugChangeBreaksLinks = product?.status === 'Published' && slug !== product.slug;
  const options = categoryOptions(categories);

  function handleError(error: Error) {
    if (showServerFieldError(error, setError, SERVER_FIELD_ERRORS)) {
      return;
    }
    if (error instanceof ApiError && error.status === 409) {
      setConflict(true);
    } else if (error instanceof ApiError && error.status === 400) {
      setFormError('products.error.rejected');
    } else {
      setFormError('products.error.saveFailed');
    }
  }

  /** Focuses the first invalid field in the order on the screen: the fields above the stock, the stock, then the SEO fields. */
  function focusFirstInvalid(found: FieldErrors<ProductFormValues>) {
    const before = FIELDS_BEFORE_STOCK.find((field) => found[field] !== undefined);
    if (before) {
      setFocus(before);
      return;
    }
    // In the order the variants are shown, which is the order of stockVariantIds.
    const badStock = stockVariantIds.find((id) => found.variantStock?.[id] !== undefined);
    if (badStock !== undefined) {
      setFocus(stockField(badStock));
      return;
    }
    const after = FIELDS_AFTER_STOCK.find((field) => found[field] !== undefined);
    if (after) {
      setFocus(after);
    }
  }

  const submit = handleSubmit((input) => {
    if (product) {
      update.mutate(
        { id: product.id, input, version: product.version },
        {
          onSuccess: () => {
            void navigate('/products');
          },
          onError: handleError,
        },
      );
    } else {
      create.mutate(input, {
        // A new product has no variants yet, so the next step is its own page, where they are added.
        onSuccess: (created) => {
          void navigate(`/products/${created.id}`);
        },
        onError: handleError,
      });
    }
  }, focusFirstInvalid);

  return (
    <form
      onSubmit={(event) => {
        setFormError(null);
        setConflict(false);
        void submit(event);
      }}
      noValidate
      aria-labelledby="product-form-title"
    >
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
        <button type="submit" disabled={save.isPending}>
          {save.isPending ? t('products.form.saving') : t('products.form.save')}
        </button>
        <Link className="button secondary" to="/products">
          {t('products.form.cancel')}
        </Link>
      </div>
    </form>
  );
}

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
