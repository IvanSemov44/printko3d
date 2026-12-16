import { zodResolver } from '@hookform/resolvers/zod';
import { ApiError, IMAGE_ALT_MAX_LENGTH, type AdminProduct } from '@storefront/shared';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { FormField } from '../../components/FormField';
import { formMessages, t, type MessageKey } from '../../i18n';
import { imageUploadSchema } from './imageValidation';
import { useUploadImage } from './useProducts';

const { read } = formMessages;

/** The translated message of a field, or undefined when the field has no error. */
function message(error: { readonly message?: string } | undefined): string | undefined {
  const key = read(error);
  return key === undefined ? undefined : t(key);
}

/** What the server's refusal means for the form: a message for the file field, or one for the whole form. */
function describeRefusal(error: Error): { fileError: MessageKey } | { formError: MessageKey } {
  if (error instanceof ApiError) {
    // 413 can also come from nginx in front of the API, without a code.
    if (error.status === 413 || error.code === 'image.too_large') {
      return { fileError: 'images.error.fileTooLarge' };
    }
    if (error.code === 'image.type_not_allowed') {
      return { fileError: 'images.error.fileType' };
    }
    if (error.code === 'image.empty') {
      return { fileError: 'images.error.fileEmpty' };
    }
    if (error.code === 'image.limit_reached') {
      return { formError: 'images.error.limitReached' };
    }
    if (error.status === 400) {
      return { formError: 'images.error.rejected' };
    }
  }
  return { formError: 'images.error.uploadFailed' };
}

export interface ImageUploadFormProps {
  product: AdminProduct;
  /** The most images are there already: the form says so and does not send. */
  full: boolean;
}

/** Uploads one image. Type and size are checked here first; the server still decides. */
export function ImageUploadForm({ product, full }: ImageUploadFormProps) {
  const upload = useUploadImage(product.id);
  // The error of the field stays until the next try, as the administrator types (decision 0040).
  const {
    register,
    handleSubmit,
    reset,
    setError,
    setFocus,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(imageUploadSchema),
    defaultValues: { file: undefined, altText: '', variantId: '' },
    reValidateMode: 'onSubmit',
  });
  const [formError, setFormError] = useState<MessageKey | null>(null);
  const [done, setDone] = useState(false);

  const submit = handleSubmit((input) => {
    upload.mutate(input, {
      onSuccess: () => {
        setDone(true);
        // Empties the fields, the chosen file too, for the next image. keepFieldsRef keeps the
        // registered fields: without it reset() drops them and setFocus finds nothing.
        reset(undefined, { keepFieldsRef: true });
        setFocus('file');
      },
      onError: (error) => {
        const refusal = describeRefusal(error);
        if ('fileError' in refusal) {
          setError('file', { type: 'server', message: refusal.fileError }, { shouldFocus: true });
        } else {
          setFormError(refusal.formError);
        }
      },
    });
  });

  return (
    <form
      onSubmit={(event) => {
        setFormError(null);
        setDone(false);
        void submit(event);
      }}
      noValidate
      aria-labelledby="image-upload-title"
      className="image-upload"
    >
      <h4 id="image-upload-title">{t('images.upload.title')}</h4>

      {/* Always in the page, so the screen reader announces the change when the text appears. */}
      <p role="status" className={upload.isPending || done ? 'field-hint' : 'visually-hidden'}>
        {upload.isPending ? t('images.upload.uploading') : done ? t('images.upload.done') : ''}
      </p>

      {full ? <p className="warning">{t('images.error.limitReached')}</p> : null}
      {formError ? (
        <p role="alert" className="form-error">
          {t(formError)}
        </p>
      ) : null}

      <FormField
        id="image-file"
        name="file"
        label={t('images.upload.file')}
        hint={t('images.upload.fileHint')}
        error={message(errors.file)}
      >
        {(control) => (
          <input
            {...control}
            {...register('file')}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={full}
          />
        )}
      </FormField>

      <FormField
        id="image-alt"
        name="altText"
        label={t('images.upload.altText')}
        hint={t('images.upload.altTextHint')}
        error={message(errors.altText)}
      >
        {(control) => (
          <input
            {...control}
            {...register('altText')}
            type="text"
            autoComplete="off"
            maxLength={IMAGE_ALT_MAX_LENGTH + 100}
            disabled={full}
          />
        )}
      </FormField>

      {product.variants.length > 0 ? (
        <FormField id="image-variant" name="variantId" label={t('images.upload.variant')}>
          {(control) => (
            <select {...control} {...register('variantId')} disabled={full}>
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
        <button type="submit" disabled={upload.isPending || full}>
          {upload.isPending ? t('images.upload.uploading') : t('images.upload.submit')}
        </button>
      </div>
    </form>
  );
}
