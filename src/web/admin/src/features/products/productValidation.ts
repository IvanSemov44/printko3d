import type { AdminFulfilmentType, ProductInput } from '@storefront/shared';
import { z } from 'zod';
import { formMessages } from '../../i18n';
import { SLUG_FORMAT, SLUG_MAX_LENGTH } from '../../components/slug';

const { key } = formMessages;

export const NAME_MAX_LENGTH = 200;
export const SHORT_DESCRIPTION_MAX_LENGTH = 200;
export const SEO_TITLE_MAX_LENGTH = 200;
export const SEO_DESCRIPTION_MAX_LENGTH = 500;

/** A whole number written with digits only, or null. Spaces, signs, decimals and exponents are not accepted. */
export function parseWholeNumber(text: string): number | null {
  const trimmed = text.trim();
  if (!/^[0-9]+$/.test(trimmed)) {
    return null;
  }
  const number = Number(trimmed);
  return Number.isSafeInteger(number) ? number : null;
}

const FULFILMENT = ['InStock', 'MadeToOrder'] as const satisfies readonly AdminFulfilmentType[];

/**
 * The product form (decision 0040). The API checks the same rules again and is the real judge; this shows the problem next to
 * the field without a round trip. `stockVariantIds` are the variants of a made-to-order product: when it becomes in-stock, the
 * stock of each of them must be given in `variantStock`, by the id of the variant, so a value stays with its variant when the
 * variants are moved. Empty for a new or in-stock product.
 */
export function productSchema(stockVariantIds: readonly string[]) {
  return z
    .object({
      categoryId: z.string().min(1, key('products.error.categoryRequired')),
      name: z
        .string()
        .trim()
        .min(1, key('products.error.nameRequired'))
        .max(NAME_MAX_LENGTH, key('products.error.nameTooLong')),
      slug: z
        .string()
        .min(1, key('products.error.slugRequired'))
        .max(SLUG_MAX_LENGTH, key('products.error.slugInvalid'))
        .regex(SLUG_FORMAT, key('products.error.slugInvalid')),
      shortDescription: z
        .string()
        .max(SHORT_DESCRIPTION_MAX_LENGTH, key('products.error.shortDescriptionTooLong')),
      description: z.string(),
      fulfilmentType: z.enum(FULFILMENT),
      leadTimeDays: z.string(),
      variantStock: z.record(z.string(), z.string()),
      seoTitle: z.string().max(SEO_TITLE_MAX_LENGTH, key('products.error.seoTitleTooLong')),
      seoDescription: z
        .string()
        .max(SEO_DESCRIPTION_MAX_LENGTH, key('products.error.seoDescriptionTooLong')),
    })
    .superRefine((values, context) => {
      if (values.fulfilmentType === 'MadeToOrder') {
        const days = parseWholeNumber(values.leadTimeDays);
        if (days === null || days < 1) {
          context.addIssue({
            code: 'custom',
            path: ['leadTimeDays'],
            message: key('products.error.leadTimeInvalid'),
          });
        }
      } else {
        stockVariantIds.forEach((id) => {
          if (parseWholeNumber(values.variantStock[id] ?? '') === null) {
            context.addIssue({
              code: 'custom',
              path: ['variantStock', id],
              message: key('products.error.variantStockInvalid'),
            });
          }
        });
      }
    })
    .transform((values): ProductInput => {
      const stock: Record<string, number> = {};
      if (values.fulfilmentType === 'InStock') {
        stockVariantIds.forEach((id) => {
          const quantity = parseWholeNumber(values.variantStock[id] ?? '');
          if (quantity !== null) {
            stock[id] = quantity;
          }
        });
      }
      return {
        categoryId: values.categoryId,
        name: values.name,
        slug: values.slug,
        shortDescription: values.shortDescription,
        description: values.description,
        fulfilmentType: values.fulfilmentType,
        leadTimeDays:
          values.fulfilmentType === 'MadeToOrder' ? parseWholeNumber(values.leadTimeDays) : null,
        seoTitle: values.seoTitle.trim() === '' ? null : values.seoTitle,
        seoDescription: values.seoDescription.trim() === '' ? null : values.seoDescription,
        ...(values.fulfilmentType === 'InStock' && stockVariantIds.length > 0
          ? { variantStock: stock }
          : {}),
      };
    });
}

export type ProductFormValues = z.input<ReturnType<typeof productSchema>>;
