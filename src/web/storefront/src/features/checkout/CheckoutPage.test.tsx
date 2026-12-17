import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { findAccessibilityViolations } from '../../testing/axe';
import { fakeServer } from '../../testing/fakeCartServer';
import { cartLineFixture, findContent, renderApp, shippingFixture } from '../../testing/renderApp';
import { orderFixture } from '../../testing/orderFixture';
import { plain } from '../../testing/text';
import {
  LINES,
  type OrdersHandler,
  stub,
  problem,
  fill,
  openCheckout,
  acceptTerms,
  submit,
  location,
  bodyOf,
  ordersSent,
} from '../../testing/checkoutPage';

describe('checkout page', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows the lines, the made-to-order note and the sum of the server beside the form', async () => {
    await openCheckout();

    const page = await findContent();
    expect(within(page).getByText('Dragon')).toBeInTheDocument();
    expect(within(page).getByText('Puzzle')).toBeInTheDocument();
    expect(within(page).getByText(/По поръчка · 7 дни/)).toBeInTheDocument();
    expect(
      within(page).getByText('Част от поръчката се изработва след плащане.'),
    ).toBeInTheDocument();
    // 45,00 for the lines and 6,00 for the delivery. The total has no role or label of its own.
    expect(plain(page.querySelector('.checkout-total strong')?.textContent ?? '')).toContain(
      '51,00',
    );
    expect(within(page).queryByRole('button', { name: /Махни|Изчисти/ })).not.toBeInTheDocument();
  });
  it('shows the delivery with its price, chosen, and adds it to the total as its own row', async () => {
    await openCheckout();

    const page = await findContent();
    expect(within(page).getByRole('radio', { name: /До адрес/ })).toBeChecked();
    expect(within(page).getByRole('radio', { name: /До адрес/ })).toHaveAccessibleName(/6,00/);
    const row = (label: string) => within(page).getByText(label, { selector: 'span' }).closest('p');
    expect(row('Артикули')).toHaveTextContent('45,00');
    expect(row('Доставка')).toHaveTextContent('6,00');
    expect(row('Общо')).toHaveTextContent('51,00');
  });
  it('asks for the price of the delivery once, for the cart of the buyer', async () => {
    const shipping = vi.fn<OrdersHandler>(() => Response.json(shippingFixture()));
    await openCheckout(fakeServer({ initial: LINES }), undefined, shipping);
    await screen.findByRole('radio', { name: /До адрес/ });

    expect(shipping).toHaveBeenCalledTimes(1);
    expect(shipping.mock.calls[0]?.[0]).toBe('/api/v1/shipping/quotes');
  });
  it('does not let the buyer order before the price of the delivery is there', async () => {
    const orders = vi.fn<OrdersHandler>();
    const user = userEvent.setup();
    await openCheckout(
      fakeServer({ initial: LINES }),
      orders,
      () => new Promise<Response>(() => undefined),
    );
    await fill(user);
    await acceptTerms(user);

    await submit(user);

    expect(screen.getByText('Цената на доставката се зарежда…')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Потвърди поръчката' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(ordersSent(orders)).toBe(0);
  });
  it('says that the cart is too heavy to deliver, with a way to the cart, and sends nothing', async () => {
    const orders = vi.fn<OrdersHandler>();
    const user = userEvent.setup();
    await openCheckout(fakeServer({ initial: LINES }), orders, () =>
      problem(422, 'shipping.too_heavy'),
    );
    await fill(user);
    await acceptTerms(user);

    await submit(user);

    const notice = await screen.findByRole('alert');
    expect(notice).toHaveTextContent('Количката е твърде тежка за доставка');
    expect(within(notice).getByRole('link', { name: 'Към количката' })).toHaveAttribute(
      'href',
      '/cart',
    );
    expect(ordersSent(orders)).toBe(0);
  });
  it('offers a retry when the price of the delivery cannot be read, and does not show what the server said', async () => {
    let calls = 0;
    const shipping = vi.fn<OrdersHandler>(() => {
      calls += 1;
      return calls === 1
        ? problem(500, 'internal.secret_detail')
        : Response.json(shippingFixture());
    });
    const user = userEvent.setup();
    await openCheckout(fakeServer({ initial: LINES }), undefined, shipping);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Цената на доставката не можа да се зареди.');
    expect(alert).not.toHaveTextContent('secret_detail');
    await user.click(within(alert).getByRole('button', { name: 'Опитай пак' }));

    expect(await screen.findByRole('radio', { name: /До адрес/ })).toBeChecked();
  });
  it('says so, and does not let the buyer order, when no delivery is offered', async () => {
    const orders = vi.fn<OrdersHandler>();
    const user = userEvent.setup();
    await openCheckout(fakeServer({ initial: LINES }), orders, () =>
      Response.json(shippingFixture({ methods: [] })),
    );
    await fill(user);
    await acceptTerms(user);

    await submit(user);

    expect(await screen.findByText(/Доставка в момента не се предлага/)).toBeInTheDocument();
    expect(ordersSent(orders)).toBe(0);
  });
  it('is kept out of search results and has its own title', async () => {
    await openCheckout();

    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe(
      'noindex',
    );
    expect(document.title).toBe('Поръчка – Test Shop');
  });
  it('sends a buyer with an empty cart back to the shop, without a form', async () => {
    stub(fakeServer());
    renderApp('/checkout');

    expect(await screen.findByText('Количката е празна')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Разгледай продуктите' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Потвърди поръчката' })).not.toBeInTheDocument();
  });
  it('places the order with the total it showed, goes to the confirmation and empties the cart', async () => {
    const server = fakeServer({ initial: LINES });
    const orders = vi.fn<OrdersHandler>(() => Response.json(orderFixture(), { status: 201 }));
    const user = userEvent.setup();
    await openCheckout(server, orders);

    await fill(user);
    await acceptTerms(user);
    await submit(user);

    await waitFor(() => {
      expect(location()).toBe('/order/12345678 PUSH');
    });
    const [url, init] = orders.mock.calls[0] ?? [];
    expect(url).toBe('/api/v1/orders');
    expect(init?.method).toBe('POST');
    expect(new Headers(init?.headers).get('X-Requested-With')).toBe('XMLHttpRequest');
    expect(bodyOf(init)).toEqual({
      name: 'Test Buyer',
      email: 'buyer@example.test',
      phone: '+359 88 000 0000',
      street: '1 Test Street',
      city: 'Sofia',
      postalCode: '1000',
      termsAccepted: true,
      shippingMethod: 'address',
      expectedTotal: 5100,
    });
  });
  it('sends one order when the button is pressed twice while it waits', async () => {
    let answer: (response: Response) => void = () => undefined;
    const orders = vi.fn<OrdersHandler>(
      () =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        }),
    );
    const user = userEvent.setup();
    await openCheckout(fakeServer({ initial: LINES }), orders);
    await fill(user);
    await acceptTerms(user);

    await submit(user);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Поръчката се изпраща…' })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
    });
    await user.click(screen.getByRole('button', { name: 'Поръчката се изпраща…' }));
    answer(Response.json(orderFixture(), { status: 201 }));

    await waitFor(() => {
      expect(location()).toBe('/order/12345678 PUSH');
    });
    expect(ordersSent(orders)).toBe(1);
  });
  it.each([
    [
      'order.total_changed',
      409,
      'Цената в количката се е променила, откакто я видя. Прегледай я и потвърди пак.',
    ],
    [
      'order.cart_not_orderable',
      422,
      'Някой артикул вече не може да се поръча. Провери количката и го махни.',
    ],
    [
      'order.stock_changed',
      409,
      'Последните бройки от някой артикул току-що бяха взети от друг купувач. Провери количката и поръчай пак.',
    ],
    ['cart.changed', 409, 'Количката се промени в същия момент. Опитай пак.'],
    ['order.shipping_unavailable', 422, 'Избраната доставка вече не е налична. Избери отново.'],
    [
      'shipping.too_heavy',
      422,
      'Пратката е твърде тежка за доставка. Намали количеството в количката.',
    ],
  ])('answers %s with a notice, a way to the cart and a fresh cart', async (code, status, text) => {
    const server = fakeServer({ initial: LINES });
    const orders = vi.fn<OrdersHandler>(() => problem(status, code));
    const user = userEvent.setup();
    await openCheckout(server, orders);
    await fill(user);
    await acceptTerms(user);
    const cartReadsBefore = server.requests.filter((r) => r.method === 'GET').length;

    await submit(user);

    const notice = await screen.findByRole('alert');
    expect(notice).toHaveTextContent(text);
    // The buyer stays on the page: it is still the address the test opened.
    expect(location()).toBe('/checkout POP');
    if (code !== 'cart.changed' && code !== 'order.shipping_unavailable') {
      expect(within(notice).getByRole('link', { name: 'Към количката' })).toHaveAttribute(
        'href',
        '/cart',
      );
    }
    await waitFor(() => {
      expect(server.requests.filter((r) => r.method === 'GET').length).toBeGreaterThan(
        cartReadsBefore,
      );
    });
    expect(screen.getByLabelText('Име и фамилия')).toHaveValue('Test Buyer');
  });
  it('sends the buyer to the cart when the server says it is empty', async () => {
    const orders = vi.fn<OrdersHandler>(() => problem(422, 'order.cart_empty'));
    const user = userEvent.setup();
    await openCheckout(fakeServer({ initial: LINES }), orders);
    await fill(user);
    await acceptTerms(user);

    await submit(user);

    await waitFor(() => {
      expect(location()).toBe('/cart REPLACE');
    });
  });
  it('says a general thing, not what the server said, when anything else goes wrong', async () => {
    const orders = vi.fn<OrdersHandler>(() => problem(500, 'internal.secret_detail'));
    const user = userEvent.setup();
    await openCheckout(fakeServer({ initial: LINES }), orders);
    await fill(user);
    await acceptTerms(user);

    await submit(user);

    const notice = await screen.findByRole('alert');
    expect(notice).toHaveTextContent('Поръчката не можа да се запази. Опитай отново след малко.');
    expect(notice).not.toHaveTextContent('secret_detail');
    expect(screen.getByLabelText('Име и фамилия')).toHaveValue('Test Buyer');
  });
  it('does not let a buyer order a line that is no longer sold, and does not price its delivery', async () => {
    const orders = vi.fn<OrdersHandler>();
    const shipping = vi.fn<OrdersHandler>();
    const user = userEvent.setup();
    await openCheckout(
      fakeServer({
        initial: [LINES[0] ?? {}, cartLineFixture({ variantId: 'v3', state: 'Archived' })],
      }),
      orders,
      shipping,
    );
    await fill(user);
    await acceptTerms(user);

    await submit(user);

    expect(
      screen.getByText('Някой артикул не може да се поръча. Върни се в количката и го махни.'),
    ).toBeInTheDocument();
    expect(ordersSent(orders)).toBe(0);
    expect(shipping).not.toHaveBeenCalled();
  });
  it('has no accessibility violations, with the form empty and with errors shown', async () => {
    const user = userEvent.setup();
    await openCheckout();

    expect(await findAccessibilityViolations()).toEqual([]);
    await submit(user);
    expect(await findAccessibilityViolations()).toEqual([]);
  });
});
