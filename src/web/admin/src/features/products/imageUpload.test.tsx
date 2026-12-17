import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BASE, MAX, image } from '../../testing/imageData';
import {
  type Refusal,
  fakeApi,
  openSection,
  altTexts,
  button,
  file,
  choose,
  typeAlt,
} from '../../testing/imagesApi';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Images section: upload', () => {
  it('sends the file, the trimmed alt text and the variant, then shows the new image and says it is done', async () => {
    const user = userEvent.setup();
    const api = fakeApi([]);
    await openSection();

    await choose(file(100, 'image/png', 'dragon.png'));
    await typeAlt('  Нов дракон  ');
    await user.selectOptions(screen.getByLabelText('Вариант'), 'v1');
    await user.click(button('Качи снимката'));

    await waitFor(() => {
      expect(altTexts()).toEqual(['Нов дракон']);
    });
    const [call] = api.writes();
    if (call === undefined) throw new Error('The upload was not sent');
    expect(call.method).toBe('POST');
    expect(call.url).toBe(`${BASE}/images`);
    const form = call.body as FormData;
    expect((form.get('file') as File).name).toBe('dragon.png');
    expect(form.get('altText')).toBe('Нов дракон');
    expect(form.get('variantId')).toBe('v1');
    expect(screen.getByRole('status')).toHaveTextContent('Снимката е качена.');
    expect(screen.getByLabelText('Описание на снимката (alt текст)')).toHaveValue('');
  });

  it('puts the focus back on the file field after an upload, ready for the next image', async () => {
    const user = userEvent.setup();
    fakeApi([]);
    await openSection();

    await choose(file(100, 'image/png'));
    await typeAlt('Дракон');
    await user.click(button('Качи снимката'));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Снимката е качена.');
    });
    await waitFor(() => {
      expect(screen.getByLabelText('Файл със снимка')).toHaveFocus();
    });
  });

  it('leaves the variant out when the image is for the whole product', async () => {
    const user = userEvent.setup();
    const api = fakeApi([]);
    await openSection();

    await choose(file(100, 'image/jpeg'));
    await typeAlt('Дракон');
    await user.click(button('Качи снимката'));

    await waitFor(() => {
      expect(altTexts()).toHaveLength(1);
    });
    expect((api.writes()[0]?.body as FormData).has('variantId')).toBe(false);
  });

  it('refuses a type that is not allowed next to the file field, without sending anything', async () => {
    const user = userEvent.setup();
    const api = fakeApi([]);
    await openSection();

    await choose(file(100, 'image/svg+xml', 'logo.jpg'));
    await typeAlt('Дракон');
    await user.click(button('Качи снимката'));

    const input = screen.getByLabelText('Файл със снимка');
    await waitFor(() => {
      expect(input).toHaveAccessibleDescription(/Не е позволен тип файл/);
    });
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveFocus();
    expect(api.writes()).toEqual([]);
  });

  it('accepts a file of exactly 5 MB and refuses one byte more next to the file field', async () => {
    const user = userEvent.setup();
    const api = fakeApi([]);
    await openSection();

    await choose(file(MAX + 1, 'image/jpeg'));
    await typeAlt('Дракон');
    await user.click(button('Качи снимката'));
    await waitFor(() => {
      expect(screen.getByLabelText('Файл със снимка')).toHaveAccessibleDescription(
        /Файлът е твърде голям/,
      );
    });
    expect(api.writes()).toEqual([]);

    await choose(file(MAX, 'image/jpeg'));
    await user.click(button('Качи снимката'));
    await waitFor(() => {
      expect(altTexts()).toHaveLength(1);
    });
  });

  it('wants a file and an alt text, and focuses the first field that is wrong', async () => {
    const user = userEvent.setup();
    const api = fakeApi([]);
    await openSection();

    await user.click(button('Качи снимката'));

    await waitFor(() => {
      expect(screen.getByLabelText('Файл със снимка')).toHaveAccessibleDescription(
        /Избери файл със снимка/,
      );
    });
    expect(screen.getByLabelText('Описание на снимката (alt текст)')).toHaveAccessibleDescription(
      /Въведи описание на снимката/,
    );
    expect(screen.getByLabelText('Файл със снимка')).toHaveFocus();
    expect(api.writes()).toEqual([]);
  });

  it('refuses an empty file and an alt text of 301 characters', async () => {
    const user = userEvent.setup();
    const api = fakeApi([]);
    await openSection();

    await choose(file(0, 'image/jpeg'));
    await typeAlt('а'.repeat(301));
    await user.click(button('Качи снимката'));

    await waitFor(() => {
      expect(screen.getByLabelText('Файл със снимка')).toHaveAccessibleDescription(
        /Файлът е празен/,
      );
    });
    expect(screen.getByLabelText('Описание на снимката (alt текст)')).toHaveAccessibleDescription(
      /най-много 300 знака/,
    );
    expect(api.writes()).toEqual([]);
  });

  it.each([
    [{ status: 400, code: 'image.type_not_allowed' }, /Не е позволен тип файл/],
    [{ status: 413, code: 'image.too_large' }, /Файлът е твърде голям/],
    [{ status: 413 }, /Файлът е твърде голям/],
    [{ status: 400, code: 'image.empty' }, /Файлът е празен/],
  ] as [Refusal, RegExp][])(
    'shows the refusal %j of the server next to the file field',
    async (refusal, message) => {
      const user = userEvent.setup();
      const api = fakeApi([]);
      await openSection();
      api.server.refuseNext = refusal;

      await choose(file(100, 'image/jpeg'));
      await typeAlt('Дракон');
      await user.click(button('Качи снимката'));

      await waitFor(() => {
        expect(screen.getByLabelText('Файл със снимка')).toHaveAccessibleDescription(message);
      });
      expect(screen.queryByRole('list', { name: 'Снимки на продукта' })).not.toBeInTheDocument();
    },
  );

  it.each([
    [{ status: 409, code: 'image.limit_reached' }, /най-много 20 снимки/],
    [{ status: 400, code: 'validation.failed' }, /Данните не са приети/],
    [{ status: 500 }, /Снимката не се качи/],
  ] as [Refusal, RegExp][])('shows the other refusal %j as an alert', async (refusal, message) => {
    const user = userEvent.setup();
    const api = fakeApi([]);
    await openSection();
    api.server.refuseNext = refusal;

    await choose(file(100, 'image/jpeg'));
    await typeAlt('Дракон');
    await user.click(button('Качи снимката'));

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
  });

  it('does not send while an upload is running, and says that it is uploading', async () => {
    const user = userEvent.setup();
    const api = fakeApi([]);
    await openSection();
    // The answer comes only when the test lets it.
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const original = globalThis.fetch;
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        await gate;
      }
      return original(url, init);
    });

    await choose(file(100, 'image/jpeg'));
    await typeAlt('Дракон');
    await user.click(button('Качи снимката'));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Качване…');
    });
    expect(screen.getByRole('button', { name: 'Качване…' })).toBeDisabled();
    release();
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Снимката е качена.');
    });
    expect(api.writes()).toHaveLength(1);
  });

  it('stops the upload when the product has the most images, and says so', async () => {
    const many = Array.from({ length: 20 }, (_, n) =>
      image(`m${String(n)}`, { sortOrder: n, isPrimary: n === 0 }),
    );
    fakeApi(many);
    await openSection();

    expect(screen.getByLabelText('Файл със снимка')).toBeDisabled();
    expect(button('Качи снимката')).toBeDisabled();
    expect(screen.getByText(/най-много 20 снимки/)).toBeInTheDocument();
  });
});
