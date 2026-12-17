import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BASE, DRAGONS, FIGURES, TOYS, fakeApi, renderAt, type } from '../../testing/categoriesApi';

afterEach(() => {
  vi.unstubAllGlobals();
});

/** The server refuses a new category with this status and code; every other request goes to the fake API. */
function refuseNewCategory(status: number, code: string) {
  const fakeFetch = globalThis.fetch;
  vi.stubGlobal('fetch', (url: string, init?: RequestInit) =>
    init?.method === 'POST' && url === BASE
      ? Promise.resolve(Response.json({ code }, { status }))
      : fakeFetch(url, init),
  );
}

describe('Category form', () => {
  it('suggests the slug from the name while typing', async () => {
    fakeApi([]);
    renderAt('/categories/new');
    await screen.findByLabelText('Име');

    await type('Име', 'Щампи и ножове');

    expect(screen.getByLabelText(/Слъг/)).toHaveValue('shtampi-i-nozhove');
  });

  it('stops following the name once the administrator edits the slug', async () => {
    fakeApi([]);
    renderAt('/categories/new');
    await screen.findByLabelText('Име');

    await type('Име', 'Фигури');
    await type('Слъг (част от адреса)', 'moi-slug');
    await type('Име', 'Фигури и играчки');

    expect(screen.getByLabelText(/Слъг/)).toHaveValue('moi-slug');
  });

  it('creates a category at the end of the list and goes back to the list', async () => {
    const user = userEvent.setup();
    const api = fakeApi([FIGURES, TOYS]);
    renderAt('/categories/new');
    await screen.findByLabelText('Име');

    await type('Име', 'Кутии');
    await type('Описание', 'Кутии за подаръци');
    await user.click(screen.getByRole('button', { name: 'Запази' }));

    expect(await screen.findByRole('list', { name: 'Категории' })).toBeInTheDocument();
    expect(api.writes()).toEqual([
      {
        method: 'POST',
        url: BASE,
        body: {
          name: 'Кутии',
          slug: 'kutii',
          parentId: null,
          description: 'Кутии за подаръци',
          sortOrder: 2,
          isActive: true,
        },
      },
    ]);
  });

  it('shows what is wrong next to each field, sends nothing and moves the focus to the first one', async () => {
    const user = userEvent.setup();
    const api = fakeApi([]);
    renderAt('/categories/new');
    await screen.findByLabelText('Име');
    await type('Слъг (част от адреса)', 'Лош слъг');
    await type('Подредба (число)', 'x');

    await user.click(screen.getByRole('button', { name: 'Запази' }));

    const name = screen.getByLabelText('Име');
    await waitFor(() => {
      expect(name).toBeInvalid();
    });
    expect(name).toHaveAccessibleDescription('Въведи име.');
    expect(name).toHaveFocus();
    expect(screen.getByLabelText(/Слъг/)).toHaveAccessibleDescription(/само малки латински букви/);
    expect(screen.getByLabelText('Подредба (число)')).toBeInvalid();
    expect(api.writes()).toEqual([]);
  });

  it('shows "слъгът е зает" next to the slug field and keeps what was typed', async () => {
    const user = userEvent.setup();
    const api = fakeApi([FIGURES]);
    renderAt('/categories/new');
    await screen.findByLabelText('Име');
    await type('Име', 'Фигури');

    await user.click(screen.getByRole('button', { name: 'Запази' }));

    await waitFor(() => {
      expect(screen.getByLabelText(/Слъг/)).toHaveAccessibleDescription(/Слъгът е зает/);
    });
    expect(screen.getByLabelText(/Слъг/)).toBeInvalid();
    expect(screen.getByLabelText(/Слъг/)).toHaveFocus();
    expect(screen.getByLabelText('Име')).toHaveValue('Фигури');
    expect(api.writes()).toHaveLength(1);
  });

  it('puts "the parent no longer exists" next to the parent field', async () => {
    const user = userEvent.setup();
    fakeApi([FIGURES]);
    refuseNewCategory(404, 'category.parent_not_found');
    renderAt('/categories/new');
    await screen.findByLabelText('Име');
    await type('Име', 'Дракони');
    await type('Родителска категория', 'figures');

    await user.click(screen.getByRole('button', { name: 'Запази' }));

    await waitFor(() => {
      expect(screen.getByLabelText('Родителска категория')).toHaveAccessibleDescription(
        'Избраната родителска категория вече не съществува. Избери друга.',
      );
    });
    expect(screen.getByLabelText('Родителска категория')).toHaveFocus();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it.each([
    [400, 'validation.failed', 'Сървърът не прие данните. Провери полетата и опитай отново.'],
    [500, 'server.error', 'Записването не успя. Опитай отново след малко.'],
  ])('says so above the form when the server answers %i', async (status, code, text) => {
    const user = userEvent.setup();
    fakeApi([FIGURES]);
    refuseNewCategory(status, code);
    renderAt('/categories/new');
    await screen.findByLabelText('Име');
    await type('Име', 'Кутии');

    await user.click(screen.getByRole('button', { name: 'Запази' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(text);
    expect(screen.getByLabelText('Име')).toHaveValue('Кутии');
  });

  it('offers only top-level categories as a parent', async () => {
    fakeApi([FIGURES, DRAGONS, TOYS]);
    renderAt('/categories/new');

    const select = await screen.findByLabelText('Родителска категория');

    const options = within(select)
      .getAllByRole('option')
      .map((option) => option.textContent);
    expect(options).toEqual(['Няма (главна категория)', 'Фигури', 'Играчки']);
  });

  describe('editing', () => {
    it('loads the category, warns about changing the slug, and does not follow the name', async () => {
      fakeApi([FIGURES, TOYS]);
      renderAt('/categories/figures');

      expect(await screen.findByLabelText('Име')).toHaveValue('Фигури');
      expect(screen.getByLabelText(/Слъг/)).toHaveValue('figuri');
      expect(screen.getByLabelText(/Слъг/)).toHaveAccessibleDescription(/старите адреси/);
      await type('Име', 'Нови фигури');
      expect(screen.getByLabelText(/Слъг/)).toHaveValue('figuri');
    });

    it('does not offer the category itself as its parent', async () => {
      fakeApi([FIGURES, TOYS]);
      renderAt('/categories/toys');

      const select = await screen.findByLabelText('Родителска категория');

      const options = within(select)
        .getAllByRole('option')
        .map((option) => option.textContent);
      expect(options).toEqual(['Няма (главна категория)', 'Фигури']);
    });

    it('does not let a category with subcategories choose a parent, and says why', async () => {
      fakeApi([FIGURES, DRAGONS, TOYS]);
      renderAt('/categories/figures');

      const select = await screen.findByLabelText('Родителска категория');

      expect(select).toBeDisabled();
      expect(select).toHaveAccessibleDescription(/не може да стане подкатегория/);
    });

    it('saves with the version the form was loaded with and goes back to the list', async () => {
      const user = userEvent.setup();
      const api = fakeApi([FIGURES, TOYS]);
      renderAt('/categories/figures');
      await screen.findByLabelText('Име');

      await type('Име', 'Нови фигури');
      await user.click(screen.getByRole('button', { name: 'Запази' }));

      expect(await screen.findByRole('list', { name: 'Категории' })).toBeInTheDocument();
      expect(api.writes()).toEqual([
        {
          method: 'PUT',
          url: `${BASE}/figures`,
          body: {
            name: 'Нови фигури',
            slug: 'figuri',
            parentId: null,
            description: null,
            sortOrder: 0,
            isActive: true,
            version: 3,
          },
        },
      ]);
    });

    it('saves a category with subcategories although its parent cannot be chosen', async () => {
      const user = userEvent.setup();
      const api = fakeApi([FIGURES, DRAGONS, TOYS]);
      renderAt('/categories/figures');
      await screen.findByLabelText('Име');

      await type('Име', 'Нови фигури');
      await user.click(screen.getByRole('button', { name: 'Запази' }));

      expect(await screen.findByRole('list', { name: 'Категории' })).toBeInTheDocument();
      expect(api.writes()).toEqual([
        expect.objectContaining({
          method: 'PUT',
          url: `${BASE}/figures`,
          body: expect.objectContaining({ name: 'Нови фигури', parentId: null }) as unknown,
        }),
      ]);
    });

    it('does not offer to switch the category off here, so the question before deactivating cannot be skipped', async () => {
      fakeApi([FIGURES]);
      renderAt('/categories/figures');
      await screen.findByLabelText('Име');

      expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
      expect(screen.getByText(/Деактивира се от списъка/)).toBeInTheDocument();
    });

    it('tells about a change by someone else, and "Презареди" loads what the server has now', async () => {
      const user = userEvent.setup();
      const api = fakeApi([FIGURES, TOYS]);
      renderAt('/categories/figures');
      await screen.findByLabelText('Име');
      const row = api.server.rows.find((item) => item.id === 'figures');
      if (row) {
        row.name = 'Фигурки от друг';
        row.version += 1;
      }

      await type('Име', 'Моето име');
      await user.click(screen.getByRole('button', { name: 'Запази' }));

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent('Някой друг промени тази категория');
      expect(screen.getByLabelText('Име')).toHaveValue('Моето име');

      await user.click(within(alert).getByRole('button', { name: 'Презареди категорията' }));

      await waitFor(() => {
        expect(screen.getByLabelText('Име')).toHaveValue('Фигурки от друг');
      });
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(row?.name).toBe('Фигурки от друг');
    });

    it('says so when the category does not exist', async () => {
      fakeApi([FIGURES]);
      renderAt('/categories/nothing');

      expect(await screen.findByRole('alert')).toHaveTextContent('Такава категория няма');
      expect(screen.getByRole('link', { name: 'Към списъка с категории' })).toBeInTheDocument();
    });
  });
});
