import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { fakeServer } from './fakeCartServer';
import {
  cartLineFixture,
  categoriesFixture,
  renderApp,
  settingsFixture,
  shippingFixture,
  stubNetwork,
} from './renderApp';

export const LINES = [
  cartLineFixture({ variantId: 'v1', quantity: 2, linePrice: 2500 }),
  cartLineFixture({
    variantId: 'v2',
    productName: 'Puzzle',
    productSlug: 'puzzle',
    variantName: 'Large',
    sku: 'PZL-L',
    unitPrice: 2000,
    linePrice: 2000,
    fulfilmentType: 'MadeToOrder',
    leadTimeDays: 7,
    availableQuantity: null,
  }),
];

export type OrdersHandler = (url: string, init?: RequestInit) => Response | Promise<Response>;

export function stub(
  server: ReturnType<typeof fakeServer>,
  orders?: OrdersHandler,
  shipping: OrdersHandler = () => Response.json(shippingFixture()),
) {
  return stubNetwork({
    settings: () => Response.json(settingsFixture()),
    categories: () => Response.json(categoriesFixture()),
    cart: server.cart,
    shipping,
    ...(orders ? { orders } : {}),
  });
}

export function problem(status: number, code: string, errors?: Record<string, string[]>) {
  return Response.json({ status, code, ...(errors ? { errors } : {}) }, { status });
}

/** Fills the form the way a buyer does, field by field. Leave a value out to leave the field empty. */
export async function fill(
  user: ReturnType<typeof userEvent.setup>,
  values: Partial<
    Record<'name' | 'email' | 'phone' | 'street' | 'city' | 'postalCode', string>
  > = {},
) {
  const all = {
    name: 'Test Buyer',
    email: 'buyer@example.test',
    phone: '+359 88 000 0000',
    street: '1 Test Street',
    city: 'Sofia',
    postalCode: '1000',
    ...values,
  };
  const labels = {
    name: 'Име и фамилия',
    email: 'Имейл',
    phone: 'Телефон',
    street: 'Улица и номер',
    city: 'Град',
    postalCode: 'Пощенски код',
  } as const;
  for (const [field, label] of Object.entries(labels) as [keyof typeof labels, string][]) {
    if (all[field] !== '') {
      await user.type(screen.getByLabelText(label), all[field]);
    }
  }
}

export async function openCheckout(
  server = fakeServer({ initial: LINES }),
  orders?: OrdersHandler,
  shipping?: OrdersHandler,
) {
  stub(server, orders, shipping);
  renderApp('/checkout');
  await screen.findByRole('heading', { level: 1, name: 'Поръчка' });
  await screen.findByRole('button', { name: 'Потвърди поръчката' });
  if (shipping === undefined) {
    // The price of the delivery is read after the cart; the buyer can order only once it is there.
    await screen.findByRole('radio', { name: /До адрес/ });
  }
}

export const acceptTerms = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole('checkbox', { name: 'Съгласен съм с Общите условия' }));

export const submit = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole('button', { name: 'Потвърди поръчката' }));

export function location(): string {
  return screen.getByTestId('location').textContent;
}

/** The JSON the page sent, read back. */
export function bodyOf(init: RequestInit | undefined): unknown {
  return typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined;
}

export function ordersSent(orders: ReturnType<typeof vi.fn>) {
  return orders.mock.calls.length;
}
