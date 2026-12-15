import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeServer } from '../../testing/fakeCartServer';
import { orderFixture } from '../../testing/orderFixture';
import {
  LINES,
  type OrdersHandler,
  problem,
  fill,
  openCheckout,
  acceptTerms,
  submit,
  bodyOf,
  ordersSent,
} from '../../testing/checkoutPage';

describe('checkout page: the fields', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('names the empty fields next to them, moves the focus to the first, and sends nothing', async () => {
    const orders = vi.fn<OrdersHandler>();
    const user = userEvent.setup();
    await openCheckout(fakeServer({ initial: LINES }), orders);

    await submit(user);

    const name = screen.getByLabelText('Име и фамилия');
    expect(name).toHaveAttribute('aria-invalid', 'true');
    expect(name).toHaveFocus();
    expect(screen.getByLabelText('Имейл')).toHaveAccessibleDescription('Попълни полето.');
    expect(
      screen.getByRole('checkbox', { name: 'Съгласен съм с Общите условия' }),
    ).toHaveAccessibleDescription('Трябва да приемеш Общите условия, за да поръчаш.');
    expect(ordersSent(orders)).toBe(0);
  });
  it('takes away the error of a field as soon as the buyer changes it, and leaves the others', async () => {
    const user = userEvent.setup();
    await openCheckout();
    await submit(user);

    await user.type(screen.getByLabelText('Име и фамилия'), 'T');
    await acceptTerms(user);

    const name = screen.getByLabelText('Име и фамилия');
    expect(name).not.toHaveAttribute('aria-invalid');
    expect(name).not.toHaveAccessibleDescription('Попълни полето.');
    expect(
      screen.getByRole('checkbox', { name: 'Съгласен съм с Общите условия' }),
    ).not.toHaveAttribute('aria-invalid');
    expect(
      screen.queryByText('Трябва да приемеш Общите условия, за да поръчаш.'),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText('Имейл')).toHaveAccessibleDescription('Попълни полето.');
  });
  it('explains a wrong email and a wrong postal code in plain words', async () => {
    const user = userEvent.setup();
    await openCheckout();

    await fill(user, { email: 'not-an-email', postalCode: '10' });
    await acceptTerms(user);
    await submit(user);

    expect(screen.getByLabelText('Имейл')).toHaveAccessibleDescription('Въведи валиден имейл.');
    expect(screen.getByLabelText('Пощенски код')).toHaveAccessibleDescription(
      'Пощенският код е четири цифри.',
    );
  });
  it('trims the fields before it sends them', async () => {
    const orders = vi.fn<OrdersHandler>(() => Response.json(orderFixture(), { status: 201 }));
    const user = userEvent.setup();
    await openCheckout(fakeServer({ initial: LINES }), orders);

    await fill(user, { name: '  Test Buyer  ', city: ' Sofia ' });
    await acceptTerms(user);
    await submit(user);

    await waitFor(() => {
      expect(ordersSent(orders)).toBe(1);
    });
    expect(bodyOf((orders.mock.calls[0] ?? [])[1])).toMatchObject({
      name: 'Test Buyer',
      city: 'Sofia',
    });
  });
  it('marks the fields the server refused, next to them', async () => {
    const orders = vi.fn<OrdersHandler>(() =>
      problem(400, 'validation.failed', { email: ['bad'], phone: ['bad'] }),
    );
    const user = userEvent.setup();
    await openCheckout(fakeServer({ initial: LINES }), orders);
    await fill(user);
    await acceptTerms(user);

    await submit(user);

    await waitFor(() => {
      expect(screen.getByLabelText('Имейл')).toHaveAttribute('aria-invalid', 'true');
    });
    expect(screen.getByLabelText('Имейл')).toHaveAccessibleDescription('Провери това поле.');
    expect(screen.getByLabelText('Телефон')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Град')).not.toHaveAttribute('aria-invalid');
  });
  it('moves the focus to the first field the server refused, in the order of the form', async () => {
    const orders = vi.fn<OrdersHandler>(() =>
      problem(400, 'validation.failed', { termsAccepted: ['bad'], phone: ['bad'] }),
    );
    const user = userEvent.setup();
    await openCheckout(fakeServer({ initial: LINES }), orders);
    await fill(user);
    await acceptTerms(user);

    await submit(user);

    await waitFor(() => {
      expect(screen.getByLabelText('Телефон')).toHaveFocus();
    });
  });
});
