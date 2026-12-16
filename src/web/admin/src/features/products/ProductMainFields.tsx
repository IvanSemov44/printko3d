import {
  FormField,
  type AdminCategory,
  type AdminProduct,
  type ProductInput,
} from '@storefront/shared';
import { useState } from 'react';
import {
  useWatch,
  type Control,
  type FieldErrors,
  type UseFormRegister,
  type UseFormSetValue,
} from 'react-hook-form';
import { message, t } from '../../i18n';
import { SLUG_MAX_LENGTH, slugFromName } from '../../components/slug';
import { categoryOptions, isCategoryHidden } from './productFormFields';
import {
  NAME_MAX_LENGTH,
  SHORT_DESCRIPTION_MAX_LENGTH,
  type ProductFormValues,
} from './productValidation';

interface ProductMainFieldsProps {
  /** The product being edited, or undefined for a new one. */
  product: AdminProduct | undefined;
  categories: readonly AdminCategory[];
  register: UseFormRegister<ProductFormValues>;
  errors: FieldErrors<ProductFormValues>;
  control: Control<ProductFormValues, unknown, ProductInput>;
  setValue: UseFormSetValue<ProductFormValues>;
}

/** The main data of a product: its category, name, slug and descriptions. */
export function ProductMainFields({
  product,
  categories,
  register,
  errors,
  control,
  setValue,
}: ProductMainFieldsProps) {
  const isEdit = product !== undefined;
  const [categoryId, slug] = useWatch({ control, name: ['categoryId', 'slug'] });
  // The slug follows the name only for a new product, and only until the administrator edits it.
  const [slugEdited, setSlugEdited] = useState(isEdit);
  const slugChangeBreaksLinks = product?.status === 'Published' && slug !== product.slug;
  const options = categoryOptions(categories);

  return (
    <>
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
    </>
  );
}
