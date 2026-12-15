import { z } from 'zod';
import { formMessages } from '../../i18n';
import { parseOrderNumber } from './myOrderFailure';

const { key } = formMessages;

/** The number as `parseOrderNumber` reads it, the same rule as for a number in an address. */
const orderNumber = z.string().transform((typed, context) => {
  const number = parseOrderNumber(typed);
  if (number === null) {
    context.addIssue({ code: 'custom', message: key('myOrder.error.numberInvalid') });
    return z.NEVER;
  }
  return number;
});

/** An email is only checked for its shape and sent without the spaces around it; the server decides whether it is the one of the order. */
const email = z
  .string()
  .trim()
  .regex(/^\S+@\S+\.\S+$/, key('myOrder.error.emailInvalid'));

/** The search of an order by its number and the email of the buyer (decisions 0036 and 0040). */
export const myOrderSchema = z.object({ number: orderNumber, email });
