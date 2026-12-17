import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { variant, product, CATEGORY_LIST } from '../../testing/productData';
import { fakeApi, renderAt, type, click, PRODUCTS } from '../../testing/productsApi';

afterEach(() => {
  vi.unstubAllGlobals();
});

/** The server refuses a new product with this status and code; every other request goes to the fake API. */
function refuseNewProduct(status: number, code: string) {
  const fakeFetch = globalThis.fetch;
  vi.stubGlobal('fetch', (url: string, init?: RequestInit) =>
    init?.method === 'POST' && url === PRODUCTS
      ? Promise.resolve(Response.json({ code }, { status }))
      : fakeFetch(url, init),
  );
}

describe('Product form', () => {
  it('shows the problems next to their fields, moves the focus to the first one and sends nothing', async () => {
    const api = fakeApi([], CATEGORY_LIST);
    renderAt('/products/new');
    await screen.findByLabelText('Име');

    await click('Запази');

    await waitFor(() => {
      expect(screen.getByLabelText('Категория')).toHaveFocus();
    });
    expect(screen.getByLabelText('Категория')).toHaveAccessibleDescription('Избери категория.');
    expect(screen.getByLabelText('Име')).toHaveAccessibleDescription('Въведи име.');
    expect(screen.getByLabelText('Адрес (слъг)')).toHaveAccessibleDescription(/Въведи адрес\./);
    expect(screen.getByLabelText('Име')).toBeInvalid();
    expect(api.writes()).toEqual([]);
  });

  it('suggests the slug from the name until the slug is edited', async () => {
    fakeApi([], CATEGORY_LIST);
    renderAt('/products/new');
    await screen.findByLabelText('Име');

    await type('Име', 'Син дракон');
    expect(screen.getByLabelText('Адрес (слъг)')).toHaveValue('sin-drakon');

    await type('Адрес (слъг)', 'moy-drakon');
    await type('Име', 'Червен дракон');
    expect(screen.getByLabelText('Адрес (слъг)')).toHaveValue('moy-drakon');
  });

  it('needs a lead time of at least one day for a made-to-order product', async () => {
    const user = userEvent.setup();
    fakeApi([], CATEGORY_LIST);
    renderAt('/products/new');
    await screen.findByLabelText('Име');
    await type('Категория', 'figures');
    await type('Име', 'Дракон');

    await user.selectOptions(screen.getByLabelText('Вид наличност'), 'MadeToOrder');
    await type('Срок за изработка (дни)', '0');
    await click('Запази');

    await waitFor(() => {
      expect(screen.getByLabelText('Срок за изработка (дни)')).toHaveFocus();
    });
    expect(screen.getByLabelText('Срок за изработка (дни)')).toHaveAccessibleDescription(/поне 1/);
  });

  it('creates the product and opens its page, where the variants are added', async () => {
    const api = fakeApi([], CATEGORY_LIST);
    renderAt('/products/new');
    await screen.findByLabelText('Име');

    await type('Категория', 'figures');
    await type('Име', 'Дракон');
    await type('Кратко описание', 'Кратко');
    await click('Запази');

    expect(await screen.findByRole('heading', { name: /Редакция на продукт/ })).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/products/new-0');
    expect(api.writes()).toEqual([
      {
        method: 'POST',
        url: PRODUCTS,
        body: {
          categoryId: 'figures',
          name: 'Дракон',
          slug: 'drakon',
          shortDescription: 'Кратко',
          description: '',
          fulfilmentType: 'InStock',
          leadTimeDays: null,
          seoTitle: null,
          seoDescription: null,
        },
      },
    ]);
    expect(screen.getByText(/Още няма варианти/)).toBeInTheDocument();
  });

  it('puts "this slug is taken" next to the slug field', async () => {
    fakeApi([product('drakon', { slug: 'drakon' })], CATEGORY_LIST);
    renderAt('/products/new');
    await screen.findByLabelText('Име');
    await type('Категория', 'figures');
    await type('Име', 'Дракон');

    await click('Запази');

    await waitFor(() => {
      expect(screen.getByLabelText('Адрес (слъг)')).toHaveAccessibleDescription(
        /вече се ползва от друг продукт/,
      );
    });
    expect(screen.getByLabelText('Адрес (слъг)')).toHaveFocus();
    expect(screen.getByLabelText('Адрес (слъг)')).toBeInvalid();
  });

  it('puts "this category no longer exists" next to the category field', async () => {
    fakeApi([], CATEGORY_LIST);
    refuseNewProduct(404, 'product.category_not_found');
    renderAt('/products/new');
    await screen.findByLabelText('Име');
    await type('Категория', 'figures');
    await type('Име', 'Дракон');

    await click('Запази');

    await waitFor(() => {
      expect(screen.getByLabelText('Категория')).toHaveAccessibleDescription(
        'Тази категория вече не съществува. Избери друга.',
      );
    });
    expect(screen.getByLabelText('Категория')).toHaveFocus();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it.each([
    [400, 'validation.failed', 'Данните не са приети. Провери полетата и опитай отново.'],
    [500, 'server.error', 'Продуктът не се запази. Опитай отново.'],
  ])('says so above the form when the server answers %i', async (status, code, text) => {
    fakeApi([], CATEGORY_LIST);
    refuseNewProduct(status, code);
    renderAt('/products/new');
    await screen.findByLabelText('Име');
    await type('Категория', 'figures');
    await type('Име', 'Дракон');

    await click('Запази');

    expect(await screen.findByRole('alert')).toHaveTextContent(text);
    expect(screen.getByTestId('location')).toHaveTextContent('/products/new');
  });

  it('warns that a product in an inactive category is not shown in the shop', async () => {
    fakeApi([], CATEGORY_LIST);
    renderAt('/products/new');
    await screen.findByLabelText('Име');

    await type('Категория', 'hidden');

    expect(screen.getByLabelText('Категория')).toHaveAccessibleDescription(
      /няма да се вижда в магазина/,
    );
  });

  it('shows a subcategory with its parent in front, after the parent', async () => {
    fakeApi([], CATEGORY_LIST);
    renderAt('/products/new');
    await screen.findByLabelText('Име');

    const options = within(screen.getByLabelText('Категория'))
      .getAllByRole('option')
      .map((option) => option.textContent);

    expect(options).toEqual(['Избери категория', 'Фигури', 'Фигури / Дракони', 'Скрити']);
  });

  it('saves the changes of a product with the version it was loaded with, and goes back to the list', async () => {
    const api = fakeApi([product('alpha', { name: 'Алфа', version: 7 })], CATEGORY_LIST);
    renderAt('/products/alpha');
    await screen.findByDisplayValue('Алфа');

    await type('Име', 'Алфа 2');
    await click('Запази');

    await waitFor(() => {
      expect(screen.getByTestId('location')).toHaveTextContent('/products');
    });
    expect(api.writes()[0]).toMatchObject({
      method: 'PUT',
      url: `${PRODUCTS}/alpha`,
      body: { name: 'Алфа 2', slug: 'alpha', version: 7 },
    });
  });

  it('warns that changing the slug of a published product breaks its links', async () => {
    fakeApi([product('alpha', { name: 'Алфа', status: 'Published' })], CATEGORY_LIST);
    renderAt('/products/alpha');
    await screen.findByDisplayValue('Алфа');

    expect(screen.getByLabelText('Адрес (слъг)')).not.toHaveAccessibleDescription(
      /спира да работи/,
    );
    await type('Адрес (слъг)', 'alfa');

    expect(screen.getByLabelText('Адрес (слъг)')).toHaveAccessibleDescription(
      /старият адрес спира да работи/,
    );
  });

  it('says so and offers to reload when someone else saved the product first', async () => {
    const api = fakeApi([product('alpha', { name: 'Алфа', version: 7 })], CATEGORY_LIST);
    renderAt('/products/alpha');
    await screen.findByDisplayValue('Алфа');
    const stored = api.server.products.at(0);
    if (stored) {
      stored.name = 'От друг';
      stored.version = 8;
    }

    await type('Име', 'Моя промяна');
    await click('Запази');

    expect(await screen.findByRole('alert')).toHaveTextContent('Някой друг промени този продукт');
    await click('Презареди');

    expect(await screen.findByDisplayValue('От друг')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('says so when the product does not exist', async () => {
    fakeApi([], CATEGORY_LIST);
    renderAt('/products/missing');

    expect(await screen.findByRole('alert')).toHaveTextContent('Този продукт не съществува.');
    expect(screen.getByRole('link', { name: 'Назад към продуктите' })).toBeInTheDocument();
  });

  describe('changing the fulfilment type', () => {
    it('clears the stock when an in-stock product becomes made-to-order, and needs a lead time', async () => {
      const user = userEvent.setup();
      const api = fakeApi(
        [product('alpha', { name: 'Алфа', variants: [variant('a1', { stockQuantity: 4 })] })],
        CATEGORY_LIST,
      );
      renderAt('/products/alpha');
      await screen.findByDisplayValue('Алфа');

      await user.selectOptions(screen.getByLabelText('Вид наличност'), 'MadeToOrder');
      expect(screen.getByLabelText('Вид наличност')).toHaveAccessibleDescription(
        /наличността на всички варианти се изчиства/,
      );
      await type('Срок за изработка (дни)', '7');
      await click('Запази');

      await waitFor(() => {
        expect(api.writes()).toHaveLength(1);
      });
      expect(api.writes()[0]?.body).toMatchObject({
        fulfilmentType: 'MadeToOrder',
        leadTimeDays: 7,
      });
      expect(api.server.products[0]?.variants[0]?.stockQuantity).toBeNull();
    });

    it('asks for the stock of every variant when a made-to-order product becomes in-stock', async () => {
      const user = userEvent.setup();
      const api = fakeApi(
        [
          product('alpha', {
            name: 'Алфа',
            fulfilmentType: 'MadeToOrder',
            leadTimeDays: 7,
            variants: [
              variant('a1', { name: 'Син', stockQuantity: null }),
              variant('a2', { name: 'Червен', stockQuantity: null, sortOrder: 1 }),
            ],
          }),
        ],
        CATEGORY_LIST,
      );
      renderAt('/products/alpha');
      await screen.findByDisplayValue('Алфа');

      await user.selectOptions(screen.getByLabelText('Вид наличност'), 'InStock');
      await type('Наличност на „Син“', '3');
      await click('Запази');

      await waitFor(() => {
        expect(screen.getByLabelText('Наличност на „Червен“')).toHaveFocus();
      });
      expect(screen.getByLabelText('Наличност на „Червен“')).toHaveAccessibleDescription(
        /цяло число, 0 или повече/,
      );
      expect(api.writes()).toEqual([]);

      await type('Наличност на „Червен“', '0');
      await click('Запази');

      await waitFor(() => {
        expect(api.writes()).toHaveLength(1);
      });
      expect(api.writes()[0]?.body).toMatchObject({
        fulfilmentType: 'InStock',
        leadTimeDays: null,
        variantStock: { a1: 3, a2: 0 },
      });
    });

    it('moves the focus to a wrong stock before a wrong SEO title, which is lower on the screen', async () => {
      const user = userEvent.setup();
      const api = fakeApi(
        [
          product('alpha', {
            name: 'Алфа',
            fulfilmentType: 'MadeToOrder',
            leadTimeDays: 7,
            variants: [variant('a1', { name: 'Син', stockQuantity: null })],
          }),
        ],
        CATEGORY_LIST,
      );
      renderAt('/products/alpha');
      await screen.findByDisplayValue('Алфа');

      await user.selectOptions(screen.getByLabelText('Вид наличност'), 'InStock');
      await type('SEO заглавие', 'а'.repeat(201));
      await click('Запази');

      await waitFor(() => {
        expect(screen.getByLabelText('Наличност на „Син“')).toHaveFocus();
      });
      expect(screen.getByLabelText('SEO заглавие')).toBeInvalid();
      expect(api.writes()).toEqual([]);
    });

    it('sends the stock by the id of each variant also when the ids look like numbers', async () => {
      const user = userEvent.setup();
      const api = fakeApi(
        [
          product('alpha', {
            name: 'Алфа',
            fulfilmentType: 'MadeToOrder',
            leadTimeDays: 7,
            variants: [
              variant('1', { name: 'Син', stockQuantity: null }),
              variant('2', { name: 'Червен', stockQuantity: null, sortOrder: 1 }),
            ],
          }),
        ],
        CATEGORY_LIST,
      );
      renderAt('/products/alpha');
      await screen.findByDisplayValue('Алфа');

      await user.selectOptions(screen.getByLabelText('Вид наличност'), 'InStock');
      await type('Наличност на „Син“', '4');
      await type('Наличност на „Червен“', '6');
      await click('Запази');

      await waitFor(() => {
        expect(api.writes()).toHaveLength(1);
      });
      expect(api.writes()[0]?.body).toMatchObject({ variantStock: { '1': 4, '2': 6 } });
    });

    it('keeps the stock with its variant when the variants are moved before the product is saved', async () => {
      const user = userEvent.setup();
      const api = fakeApi(
        [
          product('alpha', {
            name: 'Алфа',
            fulfilmentType: 'MadeToOrder',
            leadTimeDays: 7,
            variants: [
              variant('a1', { name: 'Син', stockQuantity: null }),
              variant('a2', { name: 'Червен', stockQuantity: null, sortOrder: 1 }),
            ],
          }),
        ],
        CATEGORY_LIST,
      );
      renderAt('/products/alpha');
      await screen.findByDisplayValue('Алфа');

      await user.selectOptions(screen.getByLabelText('Вид наличност'), 'InStock');
      await type('Наличност на „Син“', '5');
      await type('Наличност на „Червен“', '10');
      await user.click(screen.getByRole('button', { name: 'Премести „Червен“ нагоре' }));
      await waitFor(() => {
        expect(screen.getByRole('button', { name: 'Премести „Червен“ нагоре' })).toBeDisabled();
      });

      expect(screen.getByLabelText('Наличност на „Син“')).toHaveValue('5');
      expect(screen.getByLabelText('Наличност на „Червен“')).toHaveValue('10');
      await click('Запази');

      await waitFor(() => {
        expect(api.writes()).toHaveLength(2);
      });
      expect(api.writes()[1]?.body).toMatchObject({ variantStock: { a1: 5, a2: 10 } });
    });

    it('moves the focus to the lead time before a wrong field lower in the form, although the lead time appeared later', async () => {
      const user = userEvent.setup();
      const api = fakeApi([], CATEGORY_LIST);
      renderAt('/products/new');
      await screen.findByLabelText('Име');
      await type('Категория', 'figures');
      await type('Име', 'Дракон');

      await user.selectOptions(screen.getByLabelText('Вид наличност'), 'MadeToOrder');
      await type('Срок за изработка (дни)', '0');
      await type('SEO заглавие', 'а'.repeat(201));
      await click('Запази');

      await waitFor(() => {
        expect(screen.getByLabelText('Срок за изработка (дни)')).toHaveFocus();
      });
      expect(screen.getByLabelText('SEO заглавие')).toBeInvalid();
      expect(api.writes()).toEqual([]);
    });
  });
});
