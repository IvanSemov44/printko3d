import { IMAGE_ALT_MAX_LENGTH, IMAGE_MAX_BYTES, IMAGE_TYPES } from '@storefront/shared';
import { z } from 'zod';
import { formMessages, type MessageKey } from '../../i18n';

const { key } = formMessages;

/**
 * Checks the file before it is sent, so the administrator does not wait for a large upload that will be refused.
 * The browser knows the type only from the name of the file, so this is a convenience: the server decides the type
 * from the content of the file and has the last word.
 */
export function validateImageFile(file: File | null | undefined): MessageKey | undefined {
  if (!file) {
    return 'images.error.fileRequired';
  }
  if (file.size === 0) {
    return 'images.error.fileEmpty';
  }
  if (file.size > IMAGE_MAX_BYTES) {
    return 'images.error.fileTooLarge';
  }
  if (!(IMAGE_TYPES as readonly string[]).includes(file.type)) {
    return 'images.error.fileType';
  }
  return undefined;
}

/** The first file of the file field (a `FileList` in the page, read by its index as before), or undefined when none was chosen. */
function chosenFile(value: unknown): File | undefined {
  if (value instanceof File) {
    return value;
  }
  const first: unknown =
    typeof value === 'object' && value !== null && 0 in value ? value[0] : undefined;
  return first instanceof File ? first : undefined;
}

/** The alt text, sent without the outer spaces (decision 0040). */
const altText = z
  .string()
  .trim()
  .min(1, key('images.error.altRequired'))
  .max(IMAGE_ALT_MAX_LENGTH, key('images.error.altTooLong'));

/** The variant the image shows, or null for the whole product. */
const variantId = z.string().transform((id) => (id === '' ? null : id));

/** The upload of one image (decision 0040). The file is checked by `validateImageFile`. */
export const imageUploadSchema = z.object({
  file: z.unknown().transform((value, issues) => {
    const file = chosenFile(value);
    const error = validateImageFile(file);
    if (file === undefined || error !== undefined) {
      issues.addIssue({ code: 'custom', message: key(error ?? 'images.error.fileRequired') });
      return z.NEVER;
    }
    return file;
  }),
  altText,
  variantId,
});

/** The change of the alt text of an image and the variant it shows (decision 0040). */
export const imageEditSchema = z.object({ altText, variantId });
