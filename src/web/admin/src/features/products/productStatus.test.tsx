import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { variant, product, CATEGORY_LIST } from '../../testing/productData';
import { fakeApi, renderAt, click, PRODUCTS } from '../../testing/productsApi';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Product status', () => {
  it('publishes a draft that has an active variant, without asking, with the version', async () => {
    const api = fakeApi(
      [product('alpha', { name: 'Алфа', version: 4, variants: [variant('a1')] })],
      CATEGORY_LIST,
    );
    renderAt('/products/alpha');

    fireEvent.click(await screen.findByRole('button', { name: 'Публикувай' }));

    expect(await screen.findByText(/Сега: Публикуван/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.writes()).toEqual([
      { method: 'PUT', url: `${PRODUCTS}/alpha/status`, body: { status: 'Published', version: 4 } },
    ]);
  });

  it('says why a product without an active variant cannot be published', async () => {
    fakeApi(
      [product('alpha', { name: 'Алфа', variants: [variant('a1', { isActive: false })] })],
      CATEGORY_LIST,
    );
    renderAt('/products/alpha');

    fireEvent.click(await screen.findByRole('button', { name: 'Публикувай' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('поне един активен вариант');
    expect(screen.getByText(/Сега: Чернова/)).toBeInTheDocument();
  });

  it('asks before archiving a published product, and does nothing when the answer is "Отказ"', async () => {
    const api = fakeApi(
      [product('alpha', { name: 'Алфа', status: 'Published', variants: [variant('a1')] })],
      CATEGORY_LIST,
    );
    renderAt('/products/alpha');

    fireEvent.click(await screen.findByRole('button', { name: 'Архивирай' }));
    const dialog = screen.getByRole('dialog', { name: 'Да архивираме ли „Алфа“?' });
    expect(dialog).toHaveTextContent('Продуктът ще изчезне от магазина');
    expect(dialog).toHaveTextContent('Нищо не се изтрива');
    expect(within(dialog).getByRole('button', { name: 'Отказ' })).toHaveFocus();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Отказ' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.writes()).toEqual([]);
  });

  it('archives a published product after the confirmation', async () => {
    const api = fakeApi(
      [
        product('alpha', {
          name: 'Алфа',
          status: 'Published',
          version: 2,
          variants: [variant('a1')],
        }),
      ],
      CATEGORY_LIST,
    );
    renderAt('/products/alpha');

    fireEvent.click(await screen.findByRole('button', { name: 'Архивирай' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Архивирай' }));

    expect(await screen.findByText(/Сега: Архивиран/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.writes()).toEqual([
      { method: 'PUT', url: `${PRODUCTS}/alpha/status`, body: { status: 'Archived', version: 2 } },
    ]);
  });

  it('asks before returning a published product to draft', async () => {
    fakeApi(
      [product('alpha', { name: 'Алфа', status: 'Published', variants: [variant('a1')] })],
      CATEGORY_LIST,
    );
    renderAt('/products/alpha');

    fireEvent.click(await screen.findByRole('button', { name: 'Върни в чернова' }));

    expect(
      screen.getByRole('dialog', { name: 'Да върнем ли „Алфа“ в чернова?' }),
    ).toBeInTheDocument();
  });

  it('does not ask before archiving a draft, because nothing is hidden', async () => {
    const api = fakeApi(
      [product('alpha', { name: 'Алфа', variants: [variant('a1')] })],
      CATEGORY_LIST,
    );
    renderAt('/products/alpha');

    fireEvent.click(await screen.findByRole('button', { name: 'Архивирай' }));

    expect(await screen.findByText(/Сега: Архивиран/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.writes()).toHaveLength(1);
  });

  it('says so and offers to reload when someone else changed the product first', async () => {
    const api = fakeApi(
      [product('alpha', { name: 'Алфа', version: 3, variants: [variant('a1')] })],
      CATEGORY_LIST,
    );
    renderAt('/products/alpha');
    await screen.findByRole('button', { name: 'Публикувай' });
    const stored = api.server.products.at(0);
    if (stored) {
      stored.version = 4;
    }

    click('Публикувай');

    expect(await screen.findByRole('alert')).toHaveTextContent('Някой друг промени този продукт');
    expect(screen.getByRole('button', { name: 'Презареди' })).toBeInTheDocument();
  });
});
