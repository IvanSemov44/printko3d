import { ApiError, type AdminVariant, type VariantInput } from '@storefront/shared';
import { useState, type SyntheticEvent } from 'react';
import type { UseFormHandleSubmit, UseFormSetError } from 'react-hook-form';
import { formMessages, type MessageKey } from '../../i18n';
import { useAddVariant, useUpdateVariant } from './useProducts';
import type { VariantFormValues } from './variantValidation';

const { showServerFieldError } = formMessages;

/** The errors of the server that belong next to a field. */
const SERVER_FIELD_ERRORS = {
  'variant.sku_taken': { status: 409, field: 'sku', message: 'variants.error.skuTaken' },
} as const;

interface VariantSubmitOptions {
  productId: string;
  /** The variant being edited, or undefined for a new one. */
  variant: AdminVariant | undefined;
  /** Where a new variant goes: after the last one. */
  nextSortOrder: number;
  onDone: () => void;
  handleSubmit: UseFormHandleSubmit<VariantFormValues, VariantInput>;
  setError: UseFormSetError<VariantFormValues>;
}

/**
 * Saves the variant form: adds the variant or updates it, puts an error of the server next to its field or above the form,
 * and closes the form after the save.
 */
export function useVariantSubmit({
  productId,
  variant,
  nextSortOrder,
  onDone,
  handleSubmit,
  setError,
}: VariantSubmitOptions) {
  const add = useAddVariant(productId);
  const update = useUpdateVariant(productId);
  const save = variant ? update : add;
  const [formError, setFormError] = useState<MessageKey | null>(null);

  function handleError(error: Error) {
    if (showServerFieldError(error, setError, SERVER_FIELD_ERRORS)) {
      return;
    }
    if (error instanceof ApiError && error.status === 400) {
      setFormError('variants.error.rejected');
    } else {
      setFormError('variants.error.saveFailed');
    }
  }

  const submit = handleSubmit((input) => {
    const callbacks = { onSuccess: onDone, onError: handleError };
    if (variant) {
      update.mutate({ variantId: variant.id, input }, callbacks);
    } else {
      add.mutate({ input, sortOrder: nextSortOrder }, callbacks);
    }
  });

  function onSubmit(event: SyntheticEvent<HTMLFormElement>) {
    setFormError(null);
    void submit(event);
  }

  return { onSubmit, formError, isPending: save.isPending };
}
