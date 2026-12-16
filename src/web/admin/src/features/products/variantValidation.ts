import { parseMoneyInput, type AdminFulfilmentType, type VariantInput } from '@storefront/shared';
import { z } from 'zod';
import { formMessages } from '../../i18n';
import { parseWholeNumber } from './productValidation';

const { key } = formMessages;

export const SKU_MAX_LENGTH = 100;
export const VARIANT_NAME_MAX_LENGTH = 200;
export const MAX_ATTRIBUTES = 10;
export const ATTRIBUTE_NAME_MAX_LENGTH = 50;
export const ATTRIBUTE_VALUE_MAX_LENGTH = 100;

export interface VariantContext {
  fulfilmentType: AdminFulfilmentType;
  /** Decimals of the shop currency; prices are typed in the main unit and sent in the smallest one. */
  fractionDigits: number;
}

/** Reads "name=value" lines. Returns null when a line has no name or no "=", a name repeats, or a limit is passed. */
export function parseAttributes(text: string): Record<string, string> | null {
  const attributes: Record<string, string> = {};
  const lines = text.split(/\r?\n/).filter((line) => line.trim() !== '');
  if (lines.length > MAX_ATTRIBUTES) {
    return null;
  }
  for (const line of lines) {
    const separator = line.indexOf('=');
    if (separator < 0) {
      return null;
    }
    const name = line.slice(0, separator).trim();
    const value = line.slice(separator + 1).trim();
    if (
      name === '' ||
      value === '' ||
      name.length > ATTRIBUTE_NAME_MAX_LENGTH ||
      value.length > ATTRIBUTE_VALUE_MAX_LENGTH ||
      name in attributes
    ) {
      return null;
    }
    attributes[name] = value;
  }
  return attributes;
}

/** The attributes as the form shows them: one name=value on a line. */
export function formatAttributes(attributes: Readonly<Record<string, string>>): string {
  return Object.entries(attributes)
    .map(([name, value]) => `${name}=${value}`)
    .join('\n');
}

/**
 * The variant form (decision 0040). When it is right, it is turned into what the API takes: prices in the smallest unit (F21),
 * whole numbers for weight and stock, the SKU and the name without the outer spaces. The API checks the same rules again and is
 * the real judge.
 */
export function variantSchema(context: VariantContext) {
  const money = (text: string) => parseMoneyInput(text, context.fractionDigits);
  const isInStock = context.fulfilmentType === 'InStock';
  return z
    .object({
      sku: z
        .string()
        .trim()
        .min(1, key('variants.error.skuRequired'))
        .max(SKU_MAX_LENGTH, key('variants.error.skuTooLong')),
      name: z
        .string()
        .trim()
        .min(1, key('variants.error.nameRequired'))
        .max(VARIANT_NAME_MAX_LENGTH, key('variants.error.nameTooLong')),
      price: z.string().refine((text) => money(text) !== null, key('variants.error.priceInvalid')),
      compareAtPrice: z
        .string()
        .refine(
          (text) => text.trim() === '' || money(text) !== null,
          key('variants.error.compareAtInvalid'),
        ),
      weightGrams: z
        .string()
        .refine((text) => parseWholeNumber(text) !== null, key('variants.error.weightInvalid')),
      stockQuantity: z
        .string()
        .refine(
          (text) => !isInStock || parseWholeNumber(text) !== null,
          key('variants.error.stockRequired'),
        ),
      attributes: z
        .string()
        .refine((text) => parseAttributes(text) !== null, key('variants.error.attributesInvalid')),
    })
    .superRefine((values, issues) => {
      const price = money(values.price);
      const compareAtPrice =
        values.compareAtPrice.trim() === '' ? null : money(values.compareAtPrice);
      if (price !== null && compareAtPrice !== null && compareAtPrice < price) {
        issues.addIssue({
          code: 'custom',
          path: ['compareAtPrice'],
          message: key('variants.error.compareAtBelowPrice'),
        });
      }
    })
    .transform((values, issues): VariantInput => {
      const price = money(values.price);
      const weightGrams = parseWholeNumber(values.weightGrams);
      const attributes = parseAttributes(values.attributes);
      // The checks above have refused these already; this only tells the types. The issue still names its field, so if a
      // later change makes it reachable, the form shows it there instead of refusing to save without a word.
      if (price === null || weightGrams === null || attributes === null) {
        issues.addIssue({
          code: 'custom',
          path: [price === null ? 'price' : weightGrams === null ? 'weightGrams' : 'attributes'],
          message: key('form.error.invalid'),
        });
        return z.NEVER;
      }
      return {
        sku: values.sku,
        name: values.name,
        price,
        compareAtPrice: values.compareAtPrice.trim() === '' ? null : money(values.compareAtPrice),
        stockQuantity: isInStock ? parseWholeNumber(values.stockQuantity) : null,
        weightGrams,
        attributes,
      };
    });
}

/** What the variant form holds while the administrator types. */
export type VariantFormValues = z.input<ReturnType<typeof variantSchema>>;
