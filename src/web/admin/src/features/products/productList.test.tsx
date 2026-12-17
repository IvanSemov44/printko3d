import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { variant, product, CATEGORY_LIST } from '../../testing/productData';
import { fakeApi, renderAt, type, click, PRODUCTS } from '../../testing/productsApi';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Product list', () => {
  it('shows every status in words, the lowest price of the active variants and the stock', async () => {
    fakeApi(
      [
        product('alpha', {
          name: 'Алфа',
          status: 'Published',
          variants: [
            variant('a1', { price: 2500, stockQuantity: 3 }),
            variant('a2', { price: 1250, stockQuantity: 4 }),
            variant('a3', { price: 100, stockQuantity: 50, isActive: false }),
          ],
        }),
        product('beta', { name: 'Бета', status: 'Draft' }),
        product('gamma', { name: 'Гама', status: 'Archived', fulfilmentType: 'MadeToOrder' }),
      ],
      CATEGORY_LIST,
    );
    renderAt('/products');

    const table = await screen.findByRole('table', { name: 'Списък с продукти' });
    const alpha = within(table).getByRole('row', { name: /Алфа/ });
    expect(alpha).toHaveTextContent('Публикуван');
    expect(alpha).toHaveTextContent('Фигури');
    // 12.50 EUR: the lowest price of the active variants, as the shop currency shows it.
    expect(alpha).toHaveTextContent(/12,50/);
    expect(alpha).toHaveTextContent('7');
    expect(within(table).getByRole('row', { name: /Бета/ })).toHaveTextContent('Чернова');
    expect(within(table).getByRole('row', { name: /Бета/ })).toHaveTextContent(
      'няма активен вариант',
    );
    expect(within(table).getByRole('row', { name: /Гама/ })).toHaveTextContent('Архивиран');
    expect(within(table).getByRole('row', { name: /Гама/ })).toHaveTextContent('По поръчка');
  });

  it('gives each edit link a name that says which product it is for', async () => {
    fakeApi([product('alpha', { name: 'Алфа' })], CATEGORY_LIST);
    renderAt('/products');

    expect(await screen.findByRole('link', { name: 'Редакция на „Алфа“' })).toHaveAttribute(
      'href',
      '/products/alpha',
    );
  });

  it('asks for the status chosen, and keeps it in the address', async () => {
    const user = userEvent.setup();
    const api = fakeApi(
      [
        product('alpha', { name: 'Алфа', status: 'Published' }),
        product('beta', { name: 'Бета', status: 'Draft' }),
      ],
      CATEGORY_LIST,
    );
    renderAt('/products');
    await screen.findByRole('table');

    await user.selectOptions(screen.getByLabelText('Състояние'), 'Draft');

    await waitFor(() => {
      expect(screen.queryByText('Алфа')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Бета')).toBeInTheDocument();
    expect(api.gets(PRODUCTS).at(-1)?.url).toContain('status=Draft');
    expect(screen.getByTestId('location')).toHaveTextContent('/products?status=Draft');
  });

  it('filters by category and by a part of the name, and can clear the filters', async () => {
    const user = userEvent.setup();
    const api = fakeApi(
      [
        product('alpha', { name: 'Дракон', categoryId: 'figures' }),
        product('beta', { name: 'Дракончета', categoryId: 'dragons' }),
        product('gamma', { name: 'Робот', categoryId: 'figures' }),
      ],
      CATEGORY_LIST,
    );
    renderAt('/products');
    await screen.findByRole('table');

    await user.selectOptions(screen.getByLabelText('Категория'), 'figures');
    await waitFor(() => {
      expect(screen.queryByText('Дракончета')).not.toBeInTheDocument();
    });
    await type('Търсене по име', 'дракон');
    await click('Търси');

    await waitFor(() => {
      expect(screen.queryByText('Робот')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Дракон')).toBeInTheDocument();
    const last = api.gets(PRODUCTS).at(-1)?.url ?? '';
    expect(last).toContain('categoryId=figures');
    expect(last).toContain(`search=${encodeURIComponent('дракон')}`);

    await click('Изчисти филтрите');

    expect(await screen.findByText('Робот')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/products$/);
    expect(screen.getByLabelText('Търсене по име')).toHaveValue('');
  });

  it('says so when the filters match nothing, and when there are no products at all', async () => {
    fakeApi([product('alpha', { name: 'Алфа' })], CATEGORY_LIST);
    renderAt('/products?search=zzz');

    expect(await screen.findByText('Няма продукти по тези филтри.')).toBeInTheDocument();
  });

  it('says so when there are no products yet', async () => {
    fakeApi([], CATEGORY_LIST);
    renderAt('/products');

    expect(await screen.findByText(/Още няма продукти/)).toBeInTheDocument();
  });

  it('shows 20 products a page and goes to the next page', async () => {
    const api = fakeApi(
      Array.from({ length: 45 }, (_, index) =>
        product(`p${String(index).padStart(2, '0')}`, {
          name: `Продукт ${String(index).padStart(2, '0')}`,
        }),
      ),
      CATEGORY_LIST,
    );
    renderAt('/products');

    expect(await screen.findByText('Страница 1 от 3')).toBeInTheDocument();
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(21);
    expect(screen.getByRole('button', { name: 'Предишна страница' })).toBeDisabled();

    await click('Следваща страница');

    expect(await screen.findByText('Страница 2 от 3')).toBeInTheDocument();
    expect(api.gets(PRODUCTS).at(-1)?.url).toContain('page=2');
    expect(screen.getByTestId('location')).toHaveTextContent('page=2');
  });

  it('goes back to the first page when a filter changes', async () => {
    const user = userEvent.setup();
    const api = fakeApi(
      Array.from({ length: 45 }, (_, index) =>
        product(`p${String(index).padStart(2, '0')}`, {
          name: `Продукт ${String(index).padStart(2, '0')}`,
          status: 'Draft',
        }),
      ),
      CATEGORY_LIST,
    );
    renderAt('/products?page=2');
    expect(await screen.findByText('Страница 2 от 3')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Състояние'), 'Draft');

    expect(await screen.findByText('Страница 1 от 3')).toBeInTheDocument();
    expect(api.gets(PRODUCTS).at(-1)?.url).toBe(`${PRODUCTS}?status=Draft&page=1&pageSize=20`);
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/products\?status=Draft$/);
  });

  it('cuts a search in the address to 100 characters', async () => {
    const api = fakeApi([product('alpha', { name: 'Алфа' })], CATEGORY_LIST);
    renderAt(`/products?search=${'я'.repeat(120)}`);

    expect(await screen.findByText('Няма продукти по тези филтри.')).toBeInTheDocument();
    const sent = new URL(api.gets(PRODUCTS)[0]?.url ?? '', 'http://localhost');
    expect(sent.searchParams.get('search')).toBe('я'.repeat(100));
    expect(screen.getByLabelText('Търсене по име')).toHaveValue('я'.repeat(100));
  });

  it('ignores a page in the address that is not a number', async () => {
    const api = fakeApi([product('alpha', { name: 'Алфа' })], CATEGORY_LIST);
    renderAt('/products?page=abc&status=Deleted');

    expect(await screen.findByText('Алфа')).toBeInTheDocument();
    expect(api.gets(PRODUCTS)[0]?.url).toBe(`${PRODUCTS}?page=1&pageSize=20`);
  });

  it('says so and offers another try when the list cannot be loaded', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(Response.json({ code: 'x' }, { status: 500 }))),
    );
    renderAt('/products');

    expect(await screen.findByRole('alert')).toHaveTextContent('Продуктите не се заредиха');
    expect(screen.getByRole('button', { name: 'Опитай отново' })).toBeInTheDocument();
  });
});
