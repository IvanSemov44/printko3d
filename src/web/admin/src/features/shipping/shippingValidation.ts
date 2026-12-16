import { parseMoneyInput, type ShippingTariffStep } from '@storefront/shared';
import { z } from 'zod';
import { formMessages } from '../../i18n';

const { key } = formMessages;

/** The limits of the API (`ShippingTariffService`), which stays the judge. */
export const MAX_STEPS = 20;
export const MAX_WEIGHT_GRAMS = 1_000_000;
export const MAX_PRICE = 100_000_000;

/** The weight of a step in grams, or null when it is not a whole number from 1 to the limit. */
function readWeight(text: string): number | null {
  const trimmed = text.trim();
  const weight = /^[0-9]+$/.test(trimmed) ? Number(trimmed) : null;
  return weight === null || weight < 1 || weight > MAX_WEIGHT_GRAMS ? null : weight;
}

/**
 * The tariff form (decision 0040): every row is checked, with the prices read in the currency that has `fractionDigits`
 * decimals (F21), and the second of two rows with the same weight is marked. The steps are sent in the order of the rows.
 */
export function tariffSchema(fractionDigits: number) {
  const money = (text: string) => parseMoneyInput(text, fractionDigits);
  return z
    .object({
      steps: z.array(
        z.object({
          weight: z
            .string()
            .refine((text) => readWeight(text) !== null, key('shipping.error.weightInvalid')),
          price: z
            .string()
            .refine((text) => money(text) !== null, key('shipping.error.priceInvalid'))
            .refine((text) => (money(text) ?? 0) <= MAX_PRICE, key('shipping.error.priceTooHigh')),
        }),
      ),
    })
    .superRefine((values, issues) => {
      const seen = new Set<number>();
      values.steps.forEach((step, index) => {
        const weight = readWeight(step.weight);
        if (weight === null) {
          return;
        }
        if (seen.has(weight)) {
          issues.addIssue({
            code: 'custom',
            path: ['steps', index, 'weight'],
            message: key('shipping.error.weightRepeated'),
          });
        }
        seen.add(weight);
      });
    })
    .transform((values, issues): ShippingTariffStep[] => {
      const steps: ShippingTariffStep[] = [];
      for (const [index, step] of values.steps.entries()) {
        const weight = readWeight(step.weight);
        const price = money(step.price);
        // The checks above have refused these already; this only tells the types. The issue still names its field, so if a
        // later change makes it reachable, the form shows it there instead of refusing to save without a word.
        if (weight === null || price === null) {
          issues.addIssue({
            code: 'custom',
            path: ['steps', index, weight === null ? 'weight' : 'price'],
            message: key('form.error.invalid'),
          });
          return z.NEVER;
        }
        steps.push({ maxWeightGrams: weight, price });
      }
      return steps;
    });
}

export type TariffFormValues = z.input<ReturnType<typeof tariffSchema>>;
