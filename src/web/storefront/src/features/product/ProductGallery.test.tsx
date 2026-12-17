import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { IMAGE_BASE, stubProduct, twoVariants } from '../../testing/productPage';
import { imageFixture, renderApp, variantFixture } from '../../testing/renderApp';

describe('product page', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('gallery', () => {
    const images = [
      imageFixture({
        id: 'common',
        storageKey: 'demo/common.jpg',
        altText: 'Common',
        sortOrder: 1,
        isPrimary: true,
      }),
      imageFixture({
        id: 'small',
        variantId: 'v1',
        storageKey: 'demo/small.jpg',
        altText: 'Small only',
        sortOrder: 2,
      }),
      imageFixture({
        id: 'large',
        variantId: 'v2',
        storageKey: 'demo/large.jpg',
        altText: 'Large only',
        sortOrder: 3,
      }),
    ];
    const options = { config: { imageBaseUrl: IMAGE_BASE } };

    function thumbnails(): string[] {
      return within(screen.getByRole('region', { name: 'Снимки на продукта' }))
        .getAllByRole('button')
        .map((button) => button.getAttribute('aria-label') ?? '');
    }

    it('shows the primary image large, with alt text, size and the address from the config', async () => {
      stubProduct({ variants: twoVariants, images }, options);
      renderApp('/products/dragon');

      const large = await screen.findByRole('img', { name: 'Common' });
      expect(large).toHaveAttribute('src', 'http://img.test/demo/common.jpg');
      expect(large).toHaveAttribute('width');
      expect(large).toHaveAttribute('height');
      expect(large).not.toHaveAttribute('loading', 'lazy');
    });

    it('shows the common images and those of the selected variant, in order', async () => {
      stubProduct({ variants: twoVariants, images }, options);
      const user = userEvent.setup();
      renderApp('/products/dragon');
      await screen.findByRole('img', { name: 'Common' });

      expect(thumbnails()).toEqual(['Common', 'Small only']);

      await user.click(screen.getByRole('radio', { name: 'Large' }));

      await waitFor(() => {
        expect(thumbnails()).toEqual(['Common', 'Large only']);
      });
    });

    it('shows only the common images for a variant without its own', async () => {
      stubProduct(
        {
          variants: [
            ...twoVariants,
            variantFixture({ id: 'v3', sku: 'DRG-XL', name: 'XL', sortOrder: 3 }),
          ],
          images,
        },
        options,
      );
      renderApp('/products/dragon?variant=DRG-XL');

      await screen.findByRole('img', { name: 'Common' });
      expect(screen.queryByRole('button', { name: 'Small only' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Large only' })).not.toBeInTheDocument();
    });

    it('shows the first shown image large when the primary one belongs to another variant', async () => {
      stubProduct(
        {
          variants: twoVariants,
          images: [
            imageFixture({
              id: 'a',
              variantId: 'v2',
              storageKey: 'demo/a.jpg',
              altText: 'A',
              sortOrder: 1,
              isPrimary: true,
            }),
            imageFixture({ id: 'b', storageKey: 'demo/b.jpg', altText: 'B', sortOrder: 2 }),
          ],
        },
        options,
      );
      renderApp('/products/dragon');

      expect(await screen.findByRole('img', { name: 'B' })).toHaveAttribute(
        'src',
        'http://img.test/demo/b.jpg',
      );
    });

    it('shows the chosen thumbnail large, marks it as pressed, and loads thumbnails lazily', async () => {
      stubProduct({ variants: twoVariants, images }, options);
      const user = userEvent.setup();
      renderApp('/products/dragon');
      await screen.findByRole('img', { name: 'Common' });

      const small = screen.getByRole('button', { name: 'Small only' });
      expect(screen.getByRole('button', { name: 'Common' })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      expect(small).toHaveAttribute('aria-pressed', 'false');
      // The picture in a thumbnail is decorative (the button carries the name), so it has no role.
      expect(small.querySelector('img')).toHaveAttribute('loading', 'lazy');

      await user.click(small);

      expect(await screen.findByRole('img', { name: 'Small only' })).toHaveAttribute(
        'src',
        'http://img.test/demo/small.jpg',
      );
      expect(small).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByRole('button', { name: 'Common' })).toHaveAttribute(
        'aria-pressed',
        'false',
      );
    });

    it('has thumbnails that can be reached with the keyboard', async () => {
      stubProduct({ variants: twoVariants, images }, options);
      renderApp('/products/dragon');
      await screen.findByRole('img', { name: 'Common' });

      for (const button of within(
        screen.getByRole('region', { name: 'Снимки на продукта' }),
      ).getAllByRole('button')) {
        expect(button.tagName).toBe('BUTTON');
        expect(button).not.toHaveAttribute('tabindex', '-1');
      }
    });

    it('shows no thumbnails for a single image', async () => {
      stubProduct({ images: [images[0]] }, options);
      renderApp('/products/dragon');

      expect(await screen.findByRole('img', { name: 'Common' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Common' })).not.toBeInTheDocument();
    });

    it('names a thumbnail by its number when the image has no alt text', async () => {
      stubProduct(
        {
          images: [
            imageFixture({ id: 'a', altText: '', sortOrder: 1, isPrimary: true }),
            imageFixture({ id: 'b', altText: '', sortOrder: 2 }),
          ],
        },
        options,
      );
      renderApp('/products/dragon');

      expect(await screen.findByRole('button', { name: 'Снимка 2' })).toBeInTheDocument();
    });

    it('shows the placeholder, not a broken image, for a product without images', async () => {
      stubProduct({ images: [] }, options);
      renderApp('/products/dragon');

      expect(await screen.findByTestId('image-placeholder')).toBeInTheDocument();
      expect(screen.queryByRole('img')).not.toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 1, name: 'Dragon' })).toBeInTheDocument();
    });

    it('shows the placeholder when the environment has no image address', async () => {
      stubProduct({ images });
      renderApp('/products/dragon');

      expect((await screen.findAllByTestId('image-placeholder')).length).toBeGreaterThan(0);
      // Also a decorative <img>, which has no role, must not be there.
      expect(document.querySelector('img')).toBeNull();
    });

    it('swaps an image that fails to load for the placeholder', async () => {
      stubProduct({ images: [images[0]] }, options);
      renderApp('/products/dragon');

      // A browser fires "error" when the file does not load; userEvent has no such action.

      fireEvent.error(await screen.findByRole('img', { name: 'Common' }));

      expect(await screen.findByTestId('image-placeholder')).toBeInTheDocument();
      expect(screen.queryByRole('img')).not.toBeInTheDocument();
    });
  });
});
