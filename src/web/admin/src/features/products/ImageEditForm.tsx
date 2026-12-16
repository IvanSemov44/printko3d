import { zodResolver } from '@hookform/resolvers/zod';
import {
  ApiError,
  IMAGE_ALT_MAX_LENGTH,
  type AdminImage,
  type AdminProduct,
} from '@storefront/shared';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { FormField } from '../../components/FormField';
import { formMessages, t, type MessageKey } from '../../i18n';
import { imageEditSchema } from './imageValidation';
import { useUpdateImage } from './useProducts';

const { read } = formMessages;

export interface ImageEditFormProps {
  product: AdminProduct;
  image: AdminImage;
  onDone: () => void;
}

/** Changes the alt text of an image and the variant it shows. */
export function ImageEditForm({ product, image, onDone }: ImageEditFormProps) {
  const update = useUpdateImage(product.id);
  // The error of the field stays until the next try, as the administrator types (decision 0040).
  const {
    register,
    handleSubmit,
    setFocus,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(imageEditSchema),
    defaultValues: { altText: image.altText, variantId: image.variantId ?? '' },
    reValidateMode: 'onSubmit',
  });
  const [formError, setFormError] = useState<MessageKey | null>(null);

  // The form opens with the focus on its first field.
  useEffect(() => {
    setFocus('altText');
  }, [setFocus]);

  const submit = handleSubmit((input) => {
    update.mutate(
      { imageId: image.id, ...input },
      {
        onSuccess: onDone,
        onError: (failure) => {
          setFormError(
            failure instanceof ApiError && failure.status === 400
              ? 'images.error.rejected'
              : 'images.error.saveFailed',
          );
        },
      },
    );
  });

  const altError = read(errors.altText);

  return (
    <form
      onSubmit={(event) => {
        setFormError(null);
        void submit(event);
      }}
      noValidate
      aria-labelledby="image-edit-title"
      className="section"
    >
      <h4 id="image-edit-title">{t('images.edit.title', { alt: image.altText })}</h4>

      {formError ? (
        <p role="alert" className="form-error">
          {t(formError)}
        </p>
      ) : null}

      <FormField
        id="image-edit-alt"
        name="altText"
        label={t('images.upload.altText')}
        hint={t('images.upload.altTextHint')}
        error={altError === undefined ? undefined : t(altError)}
      >
        {(control) => (
          <input
            {...control}
            {...register('altText')}
            type="text"
            autoComplete="off"
            maxLength={IMAGE_ALT_MAX_LENGTH + 100}
          />
        )}
      </FormField>

      {product.variants.length > 0 ? (
        <FormField id="image-edit-variant" name="variantId" label={t('images.upload.variant')}>
          {(control) => (
            <select {...control} {...register('variantId')}>
              <option value="">{t('images.wholeProduct')}</option>
              {product.variants.map((variant) => (
                <option key={variant.id} value={variant.id}>
                  {variant.name}
                </option>
              ))}
            </select>
          )}
        </FormField>
      ) : null}

      <div className="form-actions">
        <button type="submit" disabled={update.isPending}>
          {update.isPending ? t('images.edit.saving') : t('images.edit.save')}
        </button>
        <button type="button" className="secondary" onClick={onDone}>
          {t('images.edit.cancel')}
        </button>
      </div>
    </form>
  );
}
