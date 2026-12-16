import { z } from 'zod';
import { formMessages } from '../../i18n';
import { SLUG_FORMAT, SLUG_MAX_LENGTH } from '../../components/slug';

const { key } = formMessages;

export const NAME_MAX_LENGTH = 200;
export const DESCRIPTION_MAX_LENGTH = 2000;

/**
 * The category form (decision 0040). The API checks the same rules again and is the real judge; this shows the problem next to
 * the field without a round trip. The name is sent without the outer spaces; the description as it was typed, or null when it
 * is only spaces; the sort order as a whole number.
 */
export const categorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, key('categories.error.nameRequired'))
    .max(NAME_MAX_LENGTH, key('categories.error.nameTooLong')),
  slug: z
    .string()
    .min(1, key('categories.error.slugRequired'))
    .max(SLUG_MAX_LENGTH, key('categories.error.slugInvalid'))
    .regex(SLUG_FORMAT, key('categories.error.slugInvalid')),
  parentId: z.string().transform((parentId) => (parentId === '' ? null : parentId)),
  description: z
    .string()
    .max(DESCRIPTION_MAX_LENGTH, key('categories.error.descriptionTooLong'))
    .transform((description) => (description.trim() === '' ? null : description)),
  sortOrder: z
    .string()
    .trim()
    .regex(/^\d+$/, key('categories.error.sortOrderInvalid'))
    .refine(
      (sortOrder) => Number.isSafeInteger(Number(sortOrder)),
      key('categories.error.sortOrderInvalid'),
    )
    .transform(Number),
  isActive: z.boolean(),
});

/** The values of the category form as the fields hold them, before the schema turns them into the input of the API. */
export type CategoryFormValues = z.input<typeof categorySchema>;
