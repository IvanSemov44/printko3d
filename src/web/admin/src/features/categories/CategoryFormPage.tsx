import { zodResolver } from '@hookform/resolvers/zod';
import { ApiError, FormField, type AdminCategory } from '@storefront/shared';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router';
import { formMessages, t, type MessageKey } from '../../i18n';
import { categorySchema, DESCRIPTION_MAX_LENGTH, NAME_MAX_LENGTH } from './categoryValidation';
import { SLUG_MAX_LENGTH, slugFromName } from '../../components/slug';
import { useAdminCategories } from '../../components/useAdminCategories';
import { useCreateCategory, useUpdateCategory } from './useCategories';

const { read, showServerFieldError } = formMessages;

/** The errors of the server that belong next to a field. */
const SERVER_FIELD_ERRORS = {
  'category.slug_taken': { status: 409, field: 'slug', message: 'categories.error.slugTaken' },
  'category.parent_not_found': {
    status: 404,
    field: 'parentId',
    message: 'categories.error.parentNotFound',
  },
} as const;

/** The translated message of a field, or undefined when the field has no error. */
function message(error: { readonly message?: string } | undefined): string | undefined {
  const key = read(error);
  return key === undefined ? undefined : t(key);
}

interface FormProps {
  category: AdminCategory | undefined;
  categories: readonly AdminCategory[];
  onReload: () => void;
}

function CategoryForm({ category, categories, onReload }: FormProps) {
  const navigate = useNavigate();
  const create = useCreateCategory();
  const update = useUpdateCategory();
  const save = category ? update : create;
  const isEdit = category !== undefined;

  // A new category goes to the end of the list unless the administrator says otherwise.
  const nextSortOrder = Math.max(-1, ...categories.map((item) => item.sortOrder)) + 1;
  // The error of the field stays until the next try, as the administrator types (decision 0040).
  const {
    register,
    handleSubmit,
    setValue,
    setError,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(categorySchema),
    defaultValues: {
      name: category?.name ?? '',
      slug: category?.slug ?? '',
      parentId: category?.parentId ?? '',
      description: category?.description ?? '',
      sortOrder: String(category?.sortOrder ?? nextSortOrder),
      isActive: category?.isActive ?? true,
    },
    reValidateMode: 'onSubmit',
  });
  // The slug follows the name only for a new category, and only until the administrator edits it.
  const [slugEdited, setSlugEdited] = useState(isEdit);
  const [formError, setFormError] = useState<MessageKey | null>(null);
  const [conflict, setConflict] = useState(false);

  // Only top-level categories can be a parent (the tree has two levels), never the category itself,
  // and a category that has subcategories cannot become a subcategory.
  const hasChildren = category ? categories.some((item) => item.parentId === category.id) : false;
  const parentOptions = categories.filter(
    (item) => item.parentId === null && item.id !== category?.id,
  );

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

  return (
    <form
      onSubmit={(event) => {
        setFormError(null);
        setConflict(false);
        void submit(event);
      }}
      noValidate
      aria-labelledby="category-form-title"
    >
      <h2 id="category-form-title">
        {isEdit ? t('categories.editTitle') : t('categories.newTitle')}
      </h2>

      {conflict ? (
        <div role="alert" className="form-error">
          <p>{t('categories.error.versionConflict')}</p>
          <button type="button" onClick={onReload}>
            {t('categories.reload')}
          </button>
        </div>
      ) : null}
      {formError ? (
        <p role="alert" className="form-error">
          {t(formError)}
        </p>
      ) : null}

      <FormField
        id="category-name"
        name="name"
        label={t('categories.form.name')}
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
        id="category-slug"
        name="slug"
        label={t('categories.form.slug')}
        hint={isEdit ? t('categories.form.slugHintEdit') : t('categories.form.slugHint')}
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
        id="category-parent"
        name="parentId"
        label={t('categories.form.parent')}
        hint={hasChildren ? t('categories.form.parentLocked') : undefined}
        error={message(errors.parentId)}
      >
        {(control) => (
          <select {...control} {...register('parentId')} disabled={hasChildren}>
            <option value="">{t('categories.form.noParent')}</option>
            {parentOptions.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name}
              </option>
            ))}
          </select>
        )}
      </FormField>

      <FormField
        id="category-description"
        name="description"
        label={t('categories.form.description')}
        error={message(errors.description)}
      >
        {(control) => (
          <textarea
            {...control}
            {...register('description')}
            rows={4}
            maxLength={DESCRIPTION_MAX_LENGTH + 100}
          />
        )}
      </FormField>

      <FormField
        id="category-sort-order"
        name="sortOrder"
        label={t('categories.form.sortOrder')}
        hint={t('categories.form.sortOrderHint')}
        error={message(errors.sortOrder)}
      >
        {(control) => (
          <input
            {...control}
            {...register('sortOrder')}
            type="text"
            inputMode="numeric"
            autoComplete="off"
          />
        )}
      </FormField>

      {isEdit ? (
        <p>
          {category.isActive
            ? t('categories.form.statusActive')
            : t('categories.form.statusInactive')}
        </p>
      ) : (
        <div className="field-check">
          <input id="category-active" {...register('isActive')} type="checkbox" />
          <label htmlFor="category-active">{t('categories.form.active')}</label>
        </div>
      )}

      <div className="form-actions">
        <button type="submit" disabled={save.isPending}>
          {save.isPending ? t('categories.form.saving') : t('categories.form.save')}
        </button>
        <Link className="button secondary" to="/categories">
          {t('categories.form.cancel')}
        </Link>
      </div>
    </form>
  );
}

/** Creates a category, or edits the one in the address (`/categories/:id`). */
export function CategoryFormPage() {
  const { id } = useParams();
  // No refetch in the background: the form keeps the version it was loaded with until the administrator reloads.
  const categories = useAdminCategories({ refetchInBackground: false });

  if (categories.isPending) {
    return <p role="status">{t('categories.loading')}</p>;
  }
  if (categories.isError) {
    return (
      <>
        <p role="alert" className="form-error">
          {t('categories.error.loadFailed')}
        </p>
        <button
          type="button"
          onClick={() => {
            void categories.refetch();
          }}
        >
          {t('auth.retry')}
        </button>
      </>
    );
  }

  const category = id === undefined ? undefined : categories.data.find((item) => item.id === id);
  if (id !== undefined && category === undefined) {
    return (
      <>
        <p role="alert" className="form-error">
          {t('categories.error.notFound')}
        </p>
        <Link to="/categories">{t('categories.backToList')}</Link>
      </>
    );
  }

  return (
    <CategoryForm
      // A new version after "Reload" starts the form again with what the server has now.
      key={category ? `${category.id}:${String(category.version)}` : 'new'}
      category={category}
      categories={categories.data}
      onReload={() => {
        void categories.refetch();
      }}
    />
  );
}
