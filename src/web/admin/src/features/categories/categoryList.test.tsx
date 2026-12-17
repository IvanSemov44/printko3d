import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BASE,
  DRAGONS,
  FIGURES,
  OLD,
  TOYS,
  category,
  fakeApi,
  renderAt,
} from '../../testing/categoriesApi';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Category list', () => {
  it('shows the categories as a tree, with the inactive ones marked in words and their products counted', async () => {
    fakeApi([FIGURES, DRAGONS, TOYS, OLD]);
    renderAt('/categories');

    const tree = await screen.findByRole('list', { name: 'Категории' });
    expect(within(tree).getByText('Фигури')).toBeInTheDocument();
    const sub = within(tree).getByRole('list', { name: 'Подкатегории на „Фигури“' });
    expect(within(sub).getByText('Дракони')).toBeInTheDocument();
    expect(within(sub).getByText(/продукти: 5/)).toBeInTheDocument();
    // The inactive row says so with text, not only with a colour.
    const oldRow = screen.getByText('Стари').closest('.category-row');
    expect(oldRow).toHaveTextContent('Неактивна');
    expect(screen.getAllByText('Неактивна')).toHaveLength(1);
  });

  it('gives every button of a row a name that says which category it is for', async () => {
    fakeApi([FIGURES, TOYS, OLD]);
    renderAt('/categories');

    expect(await screen.findByRole('link', { name: 'Редакция на „Фигури“' })).toHaveAttribute(
      'href',
      '/categories/figures',
    );
    expect(screen.getByRole('button', { name: 'Премести „Играчки“ нагоре' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Премести „Играчки“ надолу' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Деактивирай „Играчки“' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Активирай „Стари“' })).toBeInTheDocument();
  });

  it('says so when there are no categories yet', async () => {
    fakeApi([]);
    renderAt('/categories');

    expect(await screen.findByText(/Още няма категории/)).toBeInTheDocument();
  });

  it('says so and offers another try when the list cannot be loaded', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(Response.json({ code: 'x' }, { status: 500 }))),
    );
    renderAt('/categories');

    expect(await screen.findByRole('alert')).toHaveTextContent('не можаха да се заредят');
    expect(screen.getByRole('button', { name: 'Опитай отново' })).toBeInTheDocument();
  });

  describe('order', () => {
    it('moves a category down with the button, and sends the version it saw', async () => {
      const user = userEvent.setup();
      const api = fakeApi([FIGURES, TOYS]);
      renderAt('/categories');

      await user.click(await screen.findByRole('button', { name: 'Премести „Фигури“ надолу' }));

      await waitFor(() => {
        const names = screen.getAllByRole('listitem').map((item) => item.textContent);
        expect(names[0]).toContain('Играчки');
      });
      expect(api.writes()).toEqual([
        { method: 'POST', url: `${BASE}/figures/move`, body: { direction: 'Down', version: 3 } },
      ]);
    });

    it('cannot move the first category up or the last one down, and the buttons are real buttons for the keyboard', async () => {
      fakeApi([FIGURES, TOYS]);
      renderAt('/categories');

      expect(
        await screen.findByRole('button', { name: 'Премести „Фигури“ нагоре' }),
      ).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Премести „Играчки“ надолу' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Премести „Фигури“ надолу' })).toBeEnabled();
      expect(screen.getByRole('button', { name: 'Премести „Фигури“ надолу' }).tagName).toBe(
        'BUTTON',
      );
    });

    it('moves within the group of the same parent only', async () => {
      const second = category('tiny', { name: 'Малки', parentId: 'figures', sortOrder: 1 });
      fakeApi([FIGURES, { ...DRAGONS, sortOrder: 0 }, second, TOYS]);
      renderAt('/categories');

      // "Дракони" is the first subcategory, so it cannot go up, even though "Играчки" is on the same screen.
      expect(
        await screen.findByRole('button', { name: 'Премести „Дракони“ нагоре' }),
      ).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Премести „Дракони“ надолу' })).toBeEnabled();
      expect(screen.getByRole('button', { name: 'Премести „Малки“ надолу' })).toBeDisabled();
    });

    it('reloads the list and says so when someone else changed the category first', async () => {
      const user = userEvent.setup();
      const api = fakeApi([FIGURES, TOYS]);
      renderAt('/categories');
      const down = await screen.findByRole('button', { name: 'Премести „Фигури“ надолу' });
      // Someone else saves "Фигури" after the list was loaded.
      const row = api.server.rows.find((item) => item.id === 'figures');
      if (row) {
        row.version += 1;
      }

      await user.click(down);

      expect(await screen.findByRole('alert')).toHaveTextContent('Някой друг промени категорията');
      await waitFor(() => {
        expect(api.server.calls.filter((call) => call.url === BASE)).toHaveLength(2);
      });
      // With the fresh version the same action works.
      await user.click(screen.getByRole('button', { name: 'Премести „Фигури“ надолу' }));
      await waitFor(() => {
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      });
      expect(api.server.rows.find((item) => item.id === 'figures')?.sortOrder).toBe(1);
    });
  });

  describe('deactivating', () => {
    it('asks first, says what happens to the subcategories and products, and sends nothing yet', async () => {
      const user = userEvent.setup();
      const api = fakeApi([FIGURES, DRAGONS, TOYS]);
      renderAt('/categories');

      await user.click(await screen.findByRole('button', { name: 'Деактивирай „Фигури“' }));

      const dialog = screen.getByRole('dialog', { name: 'Деактивиране на „Фигури“' });
      expect(dialog).toHaveTextContent('изчезнат от магазина');
      expect(dialog).toHaveTextContent('Подкатегории: 1. Продукти: 5.');
      expect(dialog).toHaveTextContent('Нищо не се изтрива');
      expect(api.writes()).toEqual([]);
    });

    it('does nothing when the administrator cancels, with the button or with Esc', async () => {
      const user = userEvent.setup();
      const api = fakeApi([FIGURES, TOYS]);
      renderAt('/categories');

      await user.click(await screen.findByRole('button', { name: 'Деактивирай „Фигури“' }));
      await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Отказ' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Деактивирай „Фигури“' }));
      // A browser turns Esc into "cancel" on an open dialog; jsdom does not, so the test sends the event itself.
      fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

      expect(api.writes()).toEqual([]);
      expect(screen.queryByText('Неактивна')).not.toBeInTheDocument();
    });

    it('puts the focus on "Отказ", so a stray Enter does not confirm', async () => {
      const user = userEvent.setup();
      fakeApi([FIGURES]);
      renderAt('/categories');

      await user.click(await screen.findByRole('button', { name: 'Деактивирай „Фигури“' }));

      expect(
        within(screen.getByRole('dialog')).getByRole('button', { name: 'Отказ' }),
      ).toHaveFocus();
    });

    it('deactivates after the confirmation, with the version, and the row becomes inactive', async () => {
      const user = userEvent.setup();
      const api = fakeApi([FIGURES, TOYS]);
      renderAt('/categories');

      await user.click(await screen.findByRole('button', { name: 'Деактивирай „Фигури“' }));
      await user.click(
        within(screen.getByRole('dialog')).getByRole('button', { name: 'Деактивирай' }),
      );

      expect(await screen.findByText('Неактивна')).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(api.writes()).toEqual([
        { method: 'POST', url: `${BASE}/figures/deactivate`, body: { version: 3 } },
      ]);
      expect(screen.getByRole('button', { name: 'Активирай „Фигури“' })).toBeInTheDocument();
    });

    it('closes the dialog and says so when someone else changed the category first', async () => {
      const user = userEvent.setup();
      const api = fakeApi([FIGURES, TOYS]);
      renderAt('/categories');
      await user.click(await screen.findByRole('button', { name: 'Деактивирай „Фигури“' }));
      const row = api.server.rows.find((item) => item.id === 'figures');
      if (row) {
        row.version += 1;
      }

      await user.click(
        within(screen.getByRole('dialog')).getByRole('button', { name: 'Деактивирай' }),
      );

      expect(await screen.findByRole('alert')).toHaveTextContent('Някой друг промени категорията');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(row?.isActive).toBe(true);
    });
  });

  it('activates a category at once, without a question', async () => {
    const user = userEvent.setup();
    const api = fakeApi([FIGURES, OLD]);
    renderAt('/categories');

    await user.click(await screen.findByRole('button', { name: 'Активирай „Стари“' }));

    await waitFor(() => {
      expect(screen.queryByText('Неактивна')).not.toBeInTheDocument();
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.writes()).toEqual([
      { method: 'POST', url: `${BASE}/old/activate`, body: { version: 6 } },
    ]);
  });
});
