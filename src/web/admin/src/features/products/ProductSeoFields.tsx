import { FormField } from '@storefront/shared';
import type { FieldErrors, UseFormRegister } from 'react-hook-form';
import { message, t } from '../../i18n';
import {
  SEO_DESCRIPTION_MAX_LENGTH,
  SEO_TITLE_MAX_LENGTH,
  type ProductFormValues,
} from './productValidation';

interface ProductSeoFieldsProps {
  register: UseFormRegister<ProductFormValues>;
  errors: FieldErrors<ProductFormValues>;
}

/** The title and description of the product for search engines. */
export function ProductSeoFields({ register, errors }: ProductSeoFieldsProps) {
  return (
    <>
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
    </>
  );
}
