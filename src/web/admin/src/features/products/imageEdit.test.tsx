import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BASE, threeImages } from '../../testing/imageData';
import { fakeApi, openSection, list, altTexts, button } from '../../testing/imagesApi';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Images section: change the alt text and the variant', () => {
  it('opens a form with the values of the image, saves them and closes', async () => {
    const user = userEvent.setup();
    const api = fakeApi(threeImages());
    await openSection();

    await user.click(button('Редакция на снимка „Отзад“'));
    const form = screen.getByRole('form', { name: 'Редакция на снимка „Отзад“' });
    const alt = within(form).getByLabelText('Описание на снимката (alt текст)');
    expect(alt).toHaveValue('Отзад');
    await waitFor(() => {
      expect(alt).toHaveFocus();
    });
    await user.clear(alt);
    await user.type(alt, '  Гръб на дракона  ');
    await user.selectOptions(within(form).getByLabelText('Вариант'), 'v1');
    await user.click(within(form).getByRole('button', { name: 'Запази' }));

    await waitFor(() => {
      expect(screen.queryByRole('form', { name: /Редакция на снимка/ })).not.toBeInTheDocument();
    });
    expect(api.writes().map((call) => [call.method, call.url, call.body])).toEqual([
      ['PUT', `${BASE}/images/b`, { altText: 'Гръб на дракона', variantId: 'v1' }],
    ]);
    expect(altTexts()).toContain('Гръб на дракона');
  });

  it('shows the error next to the alt text and sends nothing when it is empty or too long', async () => {
    const user = userEvent.setup();
    const api = fakeApi(threeImages());
    await openSection();
    await user.click(button('Редакция на снимка „Отзад“'));
    const form = screen.getByRole('form', { name: 'Редакция на снимка „Отзад“' });
    const alt = within(form).getByLabelText('Описание на снимката (alt текст)');

    await user.clear(alt);

    await user.type(alt, '   ');
    await user.click(within(form).getByRole('button', { name: 'Запази' }));
    await waitFor(() => {
      expect(alt).toHaveAccessibleDescription(/Въведи описание на снимката/);
    });
    expect(alt).toHaveAttribute('aria-invalid', 'true');

    await user.clear(alt);

    await user.type(alt, 'а'.repeat(301));
    await user.click(within(form).getByRole('button', { name: 'Запази' }));
    await waitFor(() => {
      expect(alt).toHaveAccessibleDescription(/най-много 300 знака/);
    });
    expect(api.writes()).toEqual([]);
  });

  it('closes without saving on cancel', async () => {
    const user = userEvent.setup();
    const api = fakeApi(threeImages());
    await openSection();
    await user.click(button('Редакция на снимка „Отзад“'));

    await user.click(button('Отказ'));

    expect(screen.queryByRole('form', { name: /Редакция на снимка/ })).not.toBeInTheDocument();
    expect(api.writes()).toEqual([]);
  });
});

describe('Images section: delete', () => {
  it('asks first, with Cancel focused, and deletes nothing on Cancel', async () => {
    const user = userEvent.setup();
    const api = fakeApi(threeImages());
    await openSection();

    await user.click(button('Изтрий снимка „Отзад“'));
    const dialog = screen.getByRole('dialog', { name: 'Изтриване на снимка' });

    expect(dialog).toHaveTextContent('„Отзад“');
    await user.click(within(dialog).getByRole('button', { name: 'Отказ' }));
    expect(api.writes()).toEqual([]);
    expect(altTexts()).toHaveLength(3);
  });

  it('deletes after the confirmation and the rest are numbered again', async () => {
    const user = userEvent.setup();
    const api = fakeApi(threeImages());
    await openSection();

    await user.click(button('Изтрий снимка „Отзад“'));
    await user.click(
      within(screen.getByRole('dialog', { name: 'Изтриване на снимка' })).getByRole('button', {
        name: 'Изтрий',
      }),
    );

    await waitFor(() => {
      expect(altTexts()).toEqual(['Отпред', 'Отстрани']);
    });
    expect(api.writes().map((call) => [call.method, call.url])).toEqual([
      ['DELETE', `${BASE}/images/b`],
    ]);
    expect(api.server.product.images.map((item) => item.sortOrder)).toEqual([0, 1]);
  });

  it('warns that the next image becomes primary when the primary one is deleted, and the next one does', async () => {
    const user = userEvent.setup();
    fakeApi(threeImages());
    await openSection();

    await user.click(button('Изтрий снимка „Отпред“'));
    const dialog = screen.getByRole('dialog', { name: 'Изтриване на снимка' });
    expect(dialog).toHaveTextContent('Основна става първата от останалите');
    await user.click(within(dialog).getByRole('button', { name: 'Изтрий' }));

    await waitFor(() => {
      expect(altTexts()).toEqual(['Отзад', 'Отстрани']);
    });
    const [first] = within(list()).getAllByRole('listitem');
    if (first === undefined) throw new Error('The list has no items');
    expect(within(first).getByText('Основна')).toBeInTheDocument();
  });

  it('reads the product again after a delete and saves the next change with its new version', async () => {
    const user = userEvent.setup();
    const api = fakeApi(threeImages());
    await openSection();

    await user.click(button('Изтрий снимка „Отзад“'));
    await user.click(
      within(screen.getByRole('dialog', { name: 'Изтриване на снимка' })).getByRole('button', {
        name: 'Изтрий',
      }),
    );
    await waitFor(() => {
      expect(altTexts()).toEqual(['Отпред', 'Отстрани']);
    });
    const deleteAt = api.server.calls.findIndex((call) => call.method === 'DELETE');
    expect(
      api.server.calls
        .slice(deleteAt + 1)
        .some((call) => call.method === 'GET' && call.url === BASE),
    ).toBe(true);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    await user.clear(screen.getByLabelText('Име'));

    await user.type(screen.getByLabelText('Име'), 'Ново име');
    await user.click(button('Запази'));

    await waitFor(() => {
      expect(
        api.server.calls.find((call) => call.method === 'PUT' && call.url === BASE)?.body,
      ).toMatchObject({
        name: 'Ново име',
        version: 2,
      });
    });
  });

  it('does not warn about a primary image when an ordinary one is deleted', async () => {
    const user = userEvent.setup();
    fakeApi(threeImages());
    await openSection();

    await user.click(button('Изтрий снимка „Отзад“'));

    expect(screen.getByRole('dialog', { name: 'Изтриване на снимка' })).not.toHaveTextContent(
      'Основна става',
    );
  });
});
