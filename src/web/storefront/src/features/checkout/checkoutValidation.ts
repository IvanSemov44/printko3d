import { z } from 'zod';
import { formMessages } from '../../i18n';

const { key } = formMessages;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^[0-9+()\- ]{7,20}$/;
const POSTAL_CODE = /^[0-9]{4}$/;

function digitsIn(text: string): number {
  return text.replace(/[^0-9]/g, '').length;
}

/**
 * A text the buyer must give. It is judged trimmed and sent trimmed, as the server does, and it is no longer than its
 * column in the database (decision 0032); the server refuses a longer text.
 */
function requiredText(maxLength: number) {
  return z
    .string()
    .trim()
    .min(1, key('checkout.error.required'))
    .max(maxLength, key('checkout.error.tooLong'));
}

/**
 * The same rules as the server, so a mistake is shown before the request (decision 0040). The server judges again and
 * has the last word. A field shows only its first failed check: empty, then too long, then its shape.
 */
export const checkoutSchema = z.object({
  name: requiredText(200),
  email: requiredText(254).regex(EMAIL, key('checkout.error.email')),
  phone: requiredText(30)
    .regex(PHONE, key('checkout.error.phone'))
    .refine((phone) => digitsIn(phone) >= 7, key('checkout.error.phone')),
  street: requiredText(200),
  city: requiredText(100),
  postalCode: requiredText(20).regex(POSTAL_CODE, key('checkout.error.postalCode')),
  termsAccepted: z.boolean().refine((accepted) => accepted, key('checkout.error.terms')),
});

/** The fields of the form, as the buyer types them. */
export type CheckoutValues = z.input<typeof checkoutSchema>;

export type CheckoutField = keyof CheckoutValues;

/** The order of the fields in the form: the first one the server refused gets the focus. */
export const CHECKOUT_FIELDS: readonly CheckoutField[] = [
  'name',
  'email',
  'phone',
  'street',
  'city',
  'postalCode',
  'termsAccepted',
];
