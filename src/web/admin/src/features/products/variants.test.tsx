import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { variant, product, CATEGORY_LIST } from '../../testing/productData';
import { fakeApi, renderAt, type, click, PRODUCTS } from '../../testing/productsApi';

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Makes the server refuse every new variant with this status and code; the rest goes to the fake API. */
function refuseNewVariant(status: number, code: string) {
  const fakeFetch = globalThis.fetch;
  vi.stubGlobal('fetch', (url: string, init?: RequestInit) =>
    init?.method === 'POST' && url.endsWith('/variants')
      ? Promise.resolve(Response.json({ code }, { status }))
      : fakeFetch(url, init),
  );
}

describe('Variants', () => {
  const WITH_TWO = () =>
    product('alpha', {
      name: 'Алфа',
      status: 'Published',
      variants: [
        variant('a1', { name: 'Син', sku: 'DRG-1', price: 1500, sortOrder: 0 }),
        variant('a2', {
          name: 'Червен',
          sku: 'DRG-2',
          price: 1700,
          sortOrder: 1,
          stockQuantity: 0,
        }),
      ],
    });

  it('lists the variants with price, stock and the inactive ones marked in words', async () => {
    fakeApi(
      [
        product('alpha', {
          name: 'Алфа',
          variants: [
            variant('a1', { name: 'Син', sku: 'DRG-1', price: 1500, compareAtPrice: 1800 }),
            variant('a2', { name: 'Червен', sku: 'DRG-2', isActive: false, sortOrder: 1 }),
          ],
        }),
      ],
      CATEGORY_LIST,
    );
    renderAt('/products/alpha');

    const list = await screen.findByRole('list', { name: 'Варианти на продукта' });
    const [first, second] = within(list).getAllByRole('listitem');
    expect(first).toHaveTextContent('Син');
    expect(first).toHaveTextContent('DRG-1');
    expect(first).toHaveTextContent(/15,00/);
    expect(first).toHaveTextContent(/преди .*18,00/);
    expect(first).toHaveTextContent('наличност: 5');
    expect(second).toHaveTextContent('Неактивен');
  });

  it('gives every button of a variant a name that says which one it is for', async () => {
    fakeApi([WITH_TWO()], CATEGORY_LIST);
    renderAt('/products/alpha');

    expect(
      await screen.findByRole('button', { name: 'Премести „Син“ надолу' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Премести „Червен“ нагоре' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Редакция на „Син“' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Деактивирай „Син“' })).toBeInTheDocument();
    // The first cannot go up and the last cannot go down.
    expect(screen.getByRole('button', { name: 'Премести „Син“ нагоре' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Премести „Червен“ надолу' })).toBeDisabled();
  });

  it('adds a variant: the price is typed in the main unit and sent in the smallest one', async () => {
    const user = userEvent.setup();
    const api = fakeApi([product('alpha', { name: 'Алфа' })], CATEGORY_LIST);
    renderAt('/products/alpha');

    await user.click(await screen.findByRole('button', { name: 'Добави вариант' }));
    await waitFor(() => {
      expect(screen.getByLabelText('Артикулен номер (SKU)')).toHaveFocus();
    });
    await type('Артикулен номер (SKU)', 'DRG-1');
    await type('Име на варианта', 'Син');
    await type('Цена (EUR)', '12,50');
    await type('Стара цена (EUR)', '15');
    await type('Наличност (брой)', '8');
    await type('Атрибути', 'color=син\nsize=M');
    await click('Запази варианта');

    expect(await screen.findByRole('list', { name: 'Варианти на продукта' })).toHaveTextContent(
      'Син',
    );
    expect(screen.queryByRole('form', { name: /Нов вариант/ })).not.toBeInTheDocument();
    expect(api.writes()).toEqual([
      {
        method: 'POST',
        url: `${PRODUCTS}/alpha/variants`,
        body: {
          sku: 'DRG-1',
          name: 'Син',
          price: 1250,
          compareAtPrice: 1500,
          stockQuantity: 8,
          weightGrams: 0,
          attributes: { color: 'син', size: 'M' },
          isActive: true,
          sortOrder: 0,
        },
      },
    ]);
    // The focus does not get lost when the form closes.
    expect(screen.getByRole('heading', { name: 'Варианти' })).toHaveFocus();
  });

  it('puts a new variant after the last one', async () => {
    const user = userEvent.setup();
    const api = fakeApi([WITH_TWO()], CATEGORY_LIST);
    renderAt('/products/alpha');

    await user.click(await screen.findByRole('button', { name: 'Добави вариант' }));
    await type('Артикулен номер (SKU)', 'DRG-3');
    await type('Име на варианта', 'Зелен');
    await type('Цена (EUR)', '1');
    await type('Наличност (брой)', '1');
    await click('Запази варианта');

    await waitFor(() => {
      expect(api.writes()).toHaveLength(1);
    });
    expect(api.writes()[0]?.body).toMatchObject({ sortOrder: 2 });
  });

  it('shows the problems of the variant form next to their fields and sends nothing', async () => {
    const user = userEvent.setup();
    const api = fakeApi([product('alpha', { name: 'Алфа' })], CATEGORY_LIST);
    renderAt('/products/alpha');
    await user.click(await screen.findByRole('button', { name: 'Добави вариант' }));

    await type('Цена (EUR)', '12.345');
    await type('Стара цена (EUR)', 'abc');
    await click('Запази варианта');

    await waitFor(() => {
      expect(screen.getByLabelText('Артикулен номер (SKU)')).toHaveFocus();
    });
    expect(screen.getByLabelText('Артикулен номер (SKU)')).toHaveAccessibleDescription(
      /Въведи артикулен номер/,
    );
    expect(screen.getByLabelText('Цена (EUR)')).toHaveAccessibleDescription(/Въведи цена/);
    expect(screen.getByLabelText('Стара цена (EUR)')).toHaveAccessibleDescription(
      /Въведи стара цена/,
    );
    expect(screen.getByLabelText('Наличност (брой)')).toHaveAccessibleDescription(/цяло число/);
    expect(api.writes()).toEqual([]);
  });

  it('refuses an old price below the price, next to its field', async () => {
    const user = userEvent.setup();
    fakeApi([product('alpha', { name: 'Алфа' })], CATEGORY_LIST);
    renderAt('/products/alpha');
    await user.click(await screen.findByRole('button', { name: 'Добави вариант' }));

    await type('Артикулен номер (SKU)', 'A');
    await type('Име на варианта', 'A');
    await type('Цена (EUR)', '10');
    await type('Стара цена (EUR)', '9.99');
    await type('Наличност (брой)', '1');
    await click('Запази варианта');

    await waitFor(() => {
      expect(screen.getByLabelText('Стара цена (EUR)')).toHaveFocus();
    });
    expect(screen.getByLabelText('Стара цена (EUR)')).toHaveAccessibleDescription(
      /не може да е по-малка от цената/,
    );
  });

  it('puts "this SKU is taken" next to the SKU field', async () => {
    const user = userEvent.setup();
    fakeApi(
      [
        product('alpha', { name: 'Алфа' }),
        product('beta', { name: 'Бета', variants: [variant('b1', { sku: 'TAKEN' })] }),
      ],
      CATEGORY_LIST,
    );
    renderAt('/products/alpha');
    await user.click(await screen.findByRole('button', { name: 'Добави вариант' }));

    await type('Артикулен номер (SKU)', 'TAKEN');
    await type('Име на варианта', 'Син');
    await type('Цена (EUR)', '5');
    await type('Наличност (брой)', '1');
    await click('Запази варианта');

    await waitFor(() => {
      expect(screen.getByLabelText('Артикулен номер (SKU)')).toHaveAccessibleDescription(
        /вече се ползва/,
      );
    });
    expect(screen.getByLabelText('Артикулен номер (SKU)')).toHaveFocus();
  });

  it.each([
    [400, 'validation.failed', 'Данните не са приети. Провери полетата и опитай отново.'],
    [500, 'server.error', 'Вариантът не се запази. Опитай отново.'],
  ])('says so above the variant form when the server answers %i', async (status, code, text) => {
    const user = userEvent.setup();
    fakeApi([product('alpha', { name: 'Алфа' })], CATEGORY_LIST);
    refuseNewVariant(status, code);
    renderAt('/products/alpha');
    await user.click(await screen.findByRole('button', { name: 'Добави вариант' }));

    await type('Артикулен номер (SKU)', 'DRG-1');
    await type('Име на варианта', 'Син');
    await type('Цена (EUR)', '5');
    await type('Наличност (брой)', '1');
    await click('Запази варианта');

    expect(await screen.findByRole('alert')).toHaveTextContent(text);
    expect(screen.getByRole('form', { name: 'Нов вариант' })).toBeInTheDocument();
  });

  it('has no stock field for a made-to-order product, and sends none', async () => {
    const user = userEvent.setup();
    const api = fakeApi(
      [product('alpha', { name: 'Алфа', fulfilmentType: 'MadeToOrder', leadTimeDays: 5 })],
      CATEGORY_LIST,
    );
    renderAt('/products/alpha');

    await user.click(await screen.findByRole('button', { name: 'Добави вариант' }));
    expect(screen.queryByLabelText('Наличност (брой)')).not.toBeInTheDocument();
    await type('Артикулен номер (SKU)', 'A');
    await type('Име на варианта', 'A');
    await type('Цена (EUR)', '5');
    await click('Запази варианта');

    await waitFor(() => {
      expect(api.writes()).toHaveLength(1);
    });
    expect(api.writes()[0]?.body).toMatchObject({ stockQuantity: null });
  });

  it('opens a variant for editing with its price in the main unit, and saves the change', async () => {
    const user = userEvent.setup();
    const api = fakeApi([WITH_TWO()], CATEGORY_LIST);
    renderAt('/products/alpha');

    await user.click(await screen.findByRole('button', { name: 'Редакция на „Син“' }));
    expect(screen.getByLabelText('Цена (EUR)')).toHaveValue('15.00');
    expect(screen.getByLabelText('Артикулен номер (SKU)')).toHaveValue('DRG-1');
    await type('Цена (EUR)', '16,99');
    await click('Запази варианта');

    await waitFor(() => {
      expect(api.writes()).toHaveLength(1);
    });
    expect(api.writes()[0]).toMatchObject({
      method: 'PUT',
      url: `${PRODUCTS}/alpha/variants/a1`,
      body: { sku: 'DRG-1', price: 1699, stockQuantity: 5 },
    });
    expect(await screen.findByText(/16,99/)).toBeInTheDocument();
  });

  it('closes the form with "Отказ" and sends nothing', async () => {
    const user = userEvent.setup();
    const api = fakeApi([WITH_TWO()], CATEGORY_LIST);
    renderAt('/products/alpha');
    await user.click(await screen.findByRole('button', { name: 'Редакция на „Син“' }));

    await click('Отказ');

    expect(screen.queryByLabelText('Артикулен номер (SKU)')).not.toBeInTheDocument();
    expect(api.writes()).toEqual([]);
  });

  it('deactivates and activates a variant', async () => {
    const user = userEvent.setup();
    const api = fakeApi([WITH_TWO()], CATEGORY_LIST);
    renderAt('/products/alpha');

    await user.click(await screen.findByRole('button', { name: 'Деактивирай „Червен“' }));

    expect(await screen.findByRole('button', { name: 'Активирай „Червен“' })).toBeInTheDocument();
    expect(screen.getByText('Неактивен')).toBeInTheDocument();
    await click('Активирай „Червен“');
    expect(await screen.findByRole('button', { name: 'Деактивирай „Червен“' })).toBeInTheDocument();
    expect(api.writes().map((call) => [call.url, call.body])).toEqual([
      [`${PRODUCTS}/alpha/variants/a2/active`, { isActive: false }],
      [`${PRODUCTS}/alpha/variants/a2/active`, { isActive: true }],
    ]);
  });

  it('says why the last active variant of a published product cannot be deactivated', async () => {
    const user = userEvent.setup();
    fakeApi(
      [
        product('alpha', {
          name: 'Алфа',
          status: 'Published',
          variants: [variant('a1', { name: 'Син' })],
        }),
      ],
      CATEGORY_LIST,
    );
    renderAt('/products/alpha');

    await user.click(await screen.findByRole('button', { name: 'Деактивирай „Син“' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'последния активен вариант на публикуван продукт',
    );
    expect(screen.getByRole('button', { name: 'Деактивирай „Син“' })).toBeInTheDocument();
  });

  it('moves a variant with the buttons, and the new order is shown', async () => {
    const user = userEvent.setup();
    const api = fakeApi([WITH_TWO()], CATEGORY_LIST);
    renderAt('/products/alpha');

    await user.click(await screen.findByRole('button', { name: 'Премести „Червен“ нагоре' }));

    await waitFor(() => {
      const rows = within(screen.getByRole('list', { name: 'Варианти на продукта' })).getAllByRole(
        'listitem',
      );
      expect(rows[0]).toHaveTextContent('Червен');
    });
    expect(screen.getByRole('button', { name: 'Премести „Червен“ нагоре' })).toBeDisabled();
    expect(api.writes()).toEqual([
      { method: 'POST', url: `${PRODUCTS}/alpha/variants/a2/move`, body: { direction: 'Up' } },
    ]);
  });
});
