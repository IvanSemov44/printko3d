import { ApiError, type AdminCategory, type CategoryInput } from '@storefront/shared';
import { useState, type SyntheticEvent } from 'react';
import type { UseFormHandleSubmit, UseFormSetError } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { formMessages, type MessageKey } from '../../i18n';
import type { CategoryFormValues } from './categoryValidation';
import { useCreateCategory, useUpdateCategory } from './useCategories';

const { showServerFieldError } = formMessages;

/** The errors of the server that belong next to a field. */
const SERVER_FIELD_ERRORS = {
  'category.slug_taken': { status: 409, field: 'slug', message: 'categories.error.slugTaken' },
  'category.parent_not_found': {
    status: 404,
    field: 'parentId',
    message: 'categories.error.parentNotFound',
  },
} as const;

interface CategorySubmitOptions {
  /** The category being edited, or undefined for a new one. */
  category: AdminCategory | undefined;
  handleSubmit: UseFormHandleSubmit<CategoryFormValues, CategoryInput>;
  setError: UseFormSetError<CategoryFormValues>;
}

/**
 * Saves the category form: creates or updates the category, puts an error of the server next to its field or above the form,
 * and goes back to the list after the save.
 */
export function useCategorySubmit({ category, handleSubmit, setError }: CategorySubmitOptions) {
  const navigate = useNavigate();
  const create = useCreateCategory();
  const update = useUpdateCategory();
  const save = category ? update : create;
  const [formError, setFormError] = useState<MessageKey | null>(null);
  const [conflict, setConflict] = useState(false);

  function handleError(error: Error) {
    if (showServerFieldError(error, setError, SERVER_FIELD_ERRORS)) {
      return;
    }
    if (error instanceof ApiError && error.status === 409) {
      setConflict(true);
    } else if (error instanceof ApiError && error.status === 400) {
      setFormError('categories.error.rejected');
    } else {
      setFormError('categories.error.saveFailed');
    }
  }

  const submit = handleSubmit((input) => {
    const callbacks = {
      onSuccess: () => {
        void navigate('/categories');
      },
      onError: handleError,
    };
    if (category) {
      update.mutate({ id: category.id, input, version: category.version }, callbacks);
    } else {
      create.mutate(input, callbacks);
    }
  });

  function onSubmit(event: SyntheticEvent<HTMLFormElement>) {
    setFormError(null);
    setConflict(false);
    void submit(event);
  }

  return { onSubmit, formError, conflict, isPending: save.isPending };
}
