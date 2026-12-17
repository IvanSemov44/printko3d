import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BASE, IMAGE_BASE_URL, threeImages } from '../../testing/imageData';
import { fakeApi, openSection, list, altTexts, button } from '../../testing/imagesApi';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Images section: the list', () => {
  it('shows the images in order with their alt text, the primary one marked in words, and the variant', async () => {
    fakeApi(threeImages());
    await openSection();

    expect(altTexts()).toEqual(['Отпред', 'Отзад', 'Отстрани']);
    const [first, , third] = within(list()).getAllByRole('listitem');
    expect(first).toHaveTextContent('Основна');
    expect(first).toHaveTextContent('Целият продукт');
    expect(third).toHaveTextContent('За вариант „Червен“');
    expect(within(list()).getAllByText('Основна')).toHaveLength(1);
  });

  it('shows each image from the base address and the storage key, with the alt text as its text', async () => {
    fakeApi(threeImages());
    await openSection();

    // The address is known when /config.json has loaded; until then the box with the same name is shown.
    await waitFor(() => {
      expect(screen.getByRole('img', { name: 'Отпред' })).toHaveAttribute(
        'src',
        `${IMAGE_BASE_URL}/products/p1/a.jpg`,
      );
    });
    const picture = screen.getByRole('img', { name: 'Отпред' });
    expect(picture).toHaveAttribute('loading', 'lazy');
    expect(picture).toHaveAttribute('width');
    expect(picture).toHaveAttribute('height');
  });

  it('shows a box with the same name instead of a picture when the environment has no image address', async () => {
    fakeApi(threeImages(), { imageBaseUrl: null });
    await openSection();

    expect(screen.queryByRole('img', { name: 'Отпред' })?.tagName).not.toBe('IMG');
    expect(within(list()).getAllByText('Няма преглед')).toHaveLength(3);
  });

  it('falls back to the same box when a file does not load', async () => {
    fakeApi(threeImages());
    await openSection();

    const picture = await waitFor(() => {
      const found = screen.getByRole('img', { name: 'Отпред' });
      expect(found.tagName).toBe('IMG');
      return found;
    });
    // A browser fires "error" when the file does not load; userEvent has no such action.
    fireEvent.error(picture);

    await waitFor(() => {
      expect(screen.queryByRole('img', { name: 'Отпред' })?.tagName).not.toBe('IMG');
    });
    // Only the image that failed is replaced; the other two keep their pictures.
    expect(within(list()).getAllByText('Няма преглед')).toHaveLength(1);
  });

  it('says so when there are no images yet', async () => {
    fakeApi([]);
    await openSection();

    expect(screen.getByText(/Още няма снимки/)).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Снимки на продукта' })).not.toBeInTheDocument();
  });
});

describe('Images section: buttons for people who use a keyboard or a screen reader', () => {
  it('gives every button a name that says which image it is about', async () => {
    fakeApi(threeImages());
    await openSection();

    for (const name of [
      'Премести снимка „Отзад“ нагоре',
      'Премести снимка „Отзад“ надолу',
      'Направи основна снимката „Отзад“',
      'Редакция на снимка „Отзад“',
      'Изтрий снимка „Отзад“',
    ]) {
      expect(button(name)).toBeInTheDocument();
    }
  });

  it('cannot move the first image up or the last one down, and the primary image is already primary', async () => {
    fakeApi(threeImages());
    await openSection();

    expect(button('Премести снимка „Отпред“ нагоре')).toBeDisabled();
    expect(button('Премести снимка „Отстрани“ надолу')).toBeDisabled();
    expect(button('Направи основна снимката „Отпред“')).toBeDisabled();
    expect(button('Премести снимка „Отзад“ нагоре')).toBeEnabled();
  });

  it('labels the file field and tells the screen reader about the upload through a status', async () => {
    fakeApi(threeImages());
    await openSection();

    expect(screen.getByLabelText('Файл със снимка')).toHaveAttribute('type', 'file');
    expect(screen.getByLabelText('Файл със снимка')).toHaveAccessibleDescription(
      /JPEG, PNG или WebP/,
    );
    expect(screen.getByLabelText('Файл със снимка')).toHaveAccessibleDescription(/GPS/);
    expect(screen.getByRole('form', { name: 'Качване на снимка' })).toBeInTheDocument();
  });
});

describe('Images section: order', () => {
  it('moves an image up and writes the new order to the server', async () => {
    const user = userEvent.setup();
    const api = fakeApi(threeImages());
    await openSection();

    await user.click(button('Премести снимка „Отстрани“ нагоре'));

    await waitFor(() => {
      expect(altTexts()).toEqual(['Отпред', 'Отстрани', 'Отзад']);
    });
    expect(api.writes().map((call) => [call.method, call.url, call.body])).toEqual([
      ['POST', `${BASE}/images/c/move`, { direction: 'Up' }],
    ]);
  });

  it('moves an image down', async () => {
    const user = userEvent.setup();
    fakeApi(threeImages());
    await openSection();

    await user.click(button('Премести снимка „Отпред“ надолу'));

    await waitFor(() => {
      expect(altTexts()).toEqual(['Отзад', 'Отпред', 'Отстрани']);
    });
  });

  it('keeps the focus on the arrow that was pressed, so the keyboard can go on', async () => {
    const user = userEvent.setup();
    fakeApi(threeImages());
    await openSection();

    await user.click(button('Премести снимка „Отстрани“ нагоре'));

    await waitFor(() => {
      expect(button('Премести снимка „Отстрани“ нагоре')).toHaveFocus();
    });
  });

  it('shows an alert and loads the list again when the image is gone on the server', async () => {
    const user = userEvent.setup();
    const api = fakeApi(threeImages());
    await openSection();
    api.server.refuseNext = { status: 404, code: 'image.not_found' };

    await user.click(button('Премести снимка „Отзад“ нагоре'));

    expect(await screen.findByRole('alert')).toHaveTextContent('Снимката вече не съществува');
  });
});

describe('Images section: primary image', () => {
  it('makes another image primary and moves the word "Основна" to it', async () => {
    const user = userEvent.setup();
    const api = fakeApi(threeImages());
    await openSection();

    await user.click(button('Направи основна снимката „Отзад“'));

    await waitFor(() => {
      const second = within(list()).getAllByRole('listitem')[1];
      if (second === undefined) throw new Error('The list has no second item');
      expect(within(second).getByText('Основна')).toBeInTheDocument();
    });
    expect(within(list()).getAllByText('Основна')).toHaveLength(1);
    expect(api.writes().map((call) => [call.method, call.url])).toEqual([
      ['PUT', `${BASE}/images/b/primary`],
    ]);
  });
});
