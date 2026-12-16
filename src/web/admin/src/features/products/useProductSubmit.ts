import { ApiError, type AdminProduct, type ProductInput } from '@storefront/shared';
import { useState, type SyntheticEvent } from 'react';
import type {
  FieldErrors,
  UseFormHandleSubmit,
  UseFormSetError,
  UseFormSetFocus,
} from 'react-hook-form';
import { useNavigate } from 'react-router';
import { formMessages, type MessageKey } from '../../i18n';
import { FIELDS_AFTER_STOCK, FIELDS_BEFORE_STOCK, stockField } from './productFormFields';
import type { ProductFormValues } from './productValidation';
import { useCreateProduct, useUpdateProduct } from './useProducts';

const { showServerFieldError } = formMessages;

/** The errors of the server that belong next to a field. */
const SERVER_FIELD_ERRORS = {
  'product.slug_taken': { status: 409, field: 'slug', message: 'products.error.slugTaken' },
  'product.category_not_found': {
    status: 404,
    field: 'categoryId',
    message: 'products.error.categoryNotFound',
  },
} as const;

interface ProductSubmitOptions {
  /** The product being edited, or undefined for a new one. */
  product: AdminProduct | undefined;
  /** The variants whose stock the form asks for, in the order they are shown. */
  stockVariantIds: readonly string[];
  handleSubmit: UseFormHandleSubmit<ProductFormValues, ProductInput>;
  setError: UseFormSetError<ProductFormValues>;
  setFocus: UseFormSetFocus<ProductFormValues>;
}

/**
 * Saves the product form: creates or updates the product, puts an error of the server next to its field or above the form, and
 * opens the next page after the save.
 */
export function useProductSubmit({
  product,
  stockVariantIds,
  handleSubmit,
  setError,
  setFocus,
}: ProductSubmitOptions) {
  const navigate = useNavigate();
  const create = useCreateProduct();
  const update = useUpdateProduct();
  const save = product ? update : create;
  const [formError, setFormError] = useState<MessageKey | null>(null);
  const [conflict, setConflict] = useState(false);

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

  function onSubmit(event: SyntheticEvent<HTMLFormElement>) {
    setFormError(null);
    setConflict(false);
    void submit(event);
  }

  return { onSubmit, formError, conflict, isPending: save.isPending };
}
