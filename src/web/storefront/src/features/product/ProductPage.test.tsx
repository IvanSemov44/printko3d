import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  stub,
  stubProduct,
  location,
  findMain,
  findOffer,
  twoVariants,
} from '../../testing/productPage';
import { productDetailsFixture, renderApp, variantFixture } from '../../testing/renderApp';
import { plain } from '../../testing/text';

describe('product page', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('content', () => {
    it('shows the name, the short description and the full description', async () => {
      const fetchMock = stubProduct();
      renderApp('/products/dragon');

      expect(await screen.findByRole('heading', { level: 1, name: 'Dragon' })).toBeInTheDocument();
      expect(screen.getByText('A printed dragon')).toBeInTheDocument();
      expect(screen.getByText('Printed in PLA. Painted by hand.')).toBeInTheDocument();
      expect(fetchMock).toHaveBeenCalledWith(
        'http://api.test/api/v1/products/dragon',
        expect.anything(),
      );
    });

    it('shows descriptions as plain text, not as HTML', async () => {
      stubProduct({ description: '<b>bold</b> <img src=x onerror=alert(1)>' });
      renderApp('/products/dragon');

      const description = await screen.findByText(/bold/);
      expect(description.textContent).toBe('<b>bold</b> <img src=x onerror=alert(1)>');
      // The check is that no element was made from the text, so it looks for the elements themselves.
      expect(description.querySelector('b')).toBeNull();
      expect(description.querySelector('img')).toBeNull();
    });

    it('shows a loading state while the product loads', async () => {
      stub(() => new Promise<Response>(() => undefined));
      renderApp('/products/dragon');

      expect(await within(await findMain()).findByRole('status')).toHaveTextContent('Зареждане');
      expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
    });
  });

  describe('errors', () => {
    it('shows the not-found page when the API answers 404', async () => {
      stub(() => Response.json({ code: 'product.not_found' }, { status: 404 }));
      renderApp('/products/nothing');

      expect(
        await screen.findByRole('heading', { name: 'Страницата не е намерена' }),
      ).toBeInTheDocument();
    });

    it('shows a general message and keeps the layout on another error, then retries', async () => {
      let calls = 0;
      stub(() => {
        calls += 1;
        return calls === 1
          ? Response.json({ title: 'Boom', detail: 'secret detail' }, { status: 500 })
          : Response.json(productDetailsFixture());
      });
      const user = userEvent.setup();
      renderApp('/products/dragon');

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent('Продуктът не може да се зареди');
      expect(alert).not.toHaveTextContent('secret detail');
      expect(alert).not.toHaveTextContent('500');
      expect(screen.getByRole('banner')).toBeInTheDocument();
      expect(screen.getByRole('contentinfo')).toBeInTheDocument();

      await user.click(within(alert).getByRole('button', { name: 'Опитай пак' }));

      expect(await screen.findByRole('heading', { level: 1, name: 'Dragon' })).toBeInTheDocument();
    });
  });

  describe('price and availability', () => {
    it('formats the price with the currency and locale from the settings', async () => {
      stubProduct(
        { variants: [variantFixture({ price: 123456 })] },
        { settings: { defaultCurrency: 'USD', defaultLocale: 'en-US' } },
      );
      renderApp('/products/dragon');

      expect(plain((await findOffer()).textContent)).toContain('$1,234.56');
    });

    it('shows euro prices for the default settings', async () => {
      stubProduct();
      renderApp('/products/dragon');

      expect(plain((await findOffer()).textContent)).toContain('12,50 €');
    });

    it('shows a struck-through old price with a text for screen readers', async () => {
      stubProduct({ variants: [variantFixture({ price: 1250, compareAtPrice: 1800 })] });
      renderApp('/products/dragon');

      const offer = await findOffer();
      // <s> has no role, and the strike-through is the point of the check.
      const oldPrice = offer.querySelector('s');
      expect(plain(oldPrice?.textContent ?? null)).toBe('Стара цена: 18,00 €');
      expect(plain(offer.textContent)).toContain('12,50 €');
    });

    it.each([[null], [1250], [900]])('shows no old price for compareAtPrice %j', async (value) => {
      stubProduct({ variants: [variantFixture({ price: 1250, compareAtPrice: value })] });
      renderApp('/products/dragon');

      // <s> has no role (see above).
      expect((await findOffer()).querySelector('s')).toBeNull();
    });

    it('shows "in stock" for an available stock product', async () => {
      stubProduct();
      renderApp('/products/dragon');

      const offer = await findOffer();
      expect(offer).toHaveTextContent('В наличност');
      expect(offer).not.toHaveTextContent('Изчерпан');
    });

    it('shows "sold out" for a stock product that is not available', async () => {
      stubProduct({ variants: [variantFixture({ isAvailable: false })] });
      renderApp('/products/dragon');

      const offer = await findOffer();
      expect(offer).toHaveTextContent('Изчерпан');
      expect(offer).not.toHaveTextContent('В наличност');
    });

    it('shows "made to order" with the lead time in days', async () => {
      stubProduct({ fulfilmentType: 'MadeToOrder', leadTimeDays: 5 });
      renderApp('/products/dragon');

      expect(await findOffer()).toHaveTextContent('По поръчка · 5 дни');
    });

    it('shows "made to order" without a lead time when none is set', async () => {
      stubProduct({ fulfilmentType: 'MadeToOrder', leadTimeDays: null });
      renderApp('/products/dragon');

      const offer = await findOffer();
      expect(offer).toHaveTextContent('По поръчка');
      expect(offer).not.toHaveTextContent('дни');
    });

    it('announces changes politely', async () => {
      stubProduct();
      renderApp('/products/dragon');

      expect(await findOffer()).toHaveAttribute('aria-live', 'polite');
    });
  });

  describe('variants', () => {
    it('shows one variant without a control', async () => {
      stubProduct();
      renderApp('/products/dragon');

      const main = await findMain();
      expect(await within(main).findByText('Small')).toBeInTheDocument();
      expect(within(main).queryByRole('radio')).not.toBeInTheDocument();
      expect(within(main).queryByRole('group')).not.toBeInTheDocument();
    });

    it('offers several variants as radio buttons in a labelled group', async () => {
      stubProduct({ variants: twoVariants });
      renderApp('/products/dragon');

      const group = await screen.findByRole('group', { name: 'Вариант' });
      expect(
        within(group)
          .getAllByRole('radio')
          .map((radio) => radio.getAttribute('value')),
      ).toEqual(['DRG-S', 'DRG-L']);
      expect(within(group).getByRole('radio', { name: 'Small' })).toBeChecked();
    });

    it('selects the first available variant by default', async () => {
      stubProduct({
        variants: [
          variantFixture({
            id: 'v1',
            sku: 'A',
            name: 'Sold out',
            isAvailable: false,
            sortOrder: 1,
          }),
          variantFixture({ id: 'v2', sku: 'B', name: 'Free', price: 2000, sortOrder: 2 }),
        ],
      });
      renderApp('/products/dragon');

      expect(await screen.findByRole('radio', { name: 'Free' })).toBeChecked();
      expect(plain((await findOffer()).textContent)).toContain('20,00 €');
    });

    it('selects the first variant when none is available', async () => {
      stubProduct({
        variants: [
          variantFixture({ id: 'v1', sku: 'A', name: 'One', isAvailable: false, sortOrder: 1 }),
          variantFixture({ id: 'v2', sku: 'B', name: 'Two', isAvailable: false, sortOrder: 2 }),
        ],
      });
      renderApp('/products/dragon');

      expect(await screen.findByRole('radio', { name: /One/ })).toBeChecked();
    });

    it('takes the selected variant from the address', async () => {
      stubProduct({ variants: twoVariants });
      renderApp('/products/dragon?variant=DRG-L');

      expect(await screen.findByRole('radio', { name: 'Large' })).toBeChecked();
      expect(plain((await findOffer()).textContent)).toContain('24,00 €');
    });

    it('uses the default variant for an unknown variant in the address', async () => {
      stubProduct({ variants: twoVariants });
      renderApp('/products/dragon?variant=nope');

      expect(await screen.findByRole('radio', { name: 'Small' })).toBeChecked();
    });

    it('changes the price and the availability, and the address, when another variant is chosen', async () => {
      stubProduct({
        variants: [
          variantFixture({ id: 'v1', sku: 'DRG-S', name: 'Small', price: 1250, sortOrder: 1 }),
          variantFixture({
            id: 'v2',
            sku: 'DRG-L',
            name: 'Large',
            price: 2400,
            isAvailable: false,
            sortOrder: 2,
          }),
        ],
      });
      const user = userEvent.setup();
      renderApp('/products/dragon');
      await screen.findByRole('group', { name: 'Вариант' });
      expect(location()).toBe('/products/dragon POP');

      await user.click(screen.getByRole('radio', { name: /Large/ }));

      const offer = await findOffer();
      await waitFor(() => {
        expect(plain(offer.textContent)).toContain('24,00 €');
      });
      expect(offer).toHaveTextContent('Изчерпан');
      expect(screen.getByRole('radio', { name: /Large/ })).toBeChecked();
      expect(location()).toBe('/products/dragon?variant=DRG-L REPLACE');
    });

    it('shows a sold-out variant as such, in words, and lets it be chosen', async () => {
      stubProduct({
        variants: [
          variantFixture({ id: 'v1', sku: 'A', name: 'Small', sortOrder: 1 }),
          variantFixture({ id: 'v2', sku: 'B', name: 'Large', isAvailable: false, sortOrder: 2 }),
        ],
      });
      const user = userEvent.setup();
      renderApp('/products/dragon');

      const soldOut = await screen.findByRole('radio', { name: 'Large (Изчерпан)' });
      expect(soldOut).toBeEnabled();
      expect(screen.getByRole('radio', { name: 'Small' })).toBeEnabled();
      await user.click(soldOut);
      expect(soldOut).toBeChecked();
    });

    it('keeps other parts of the address when a variant is chosen', async () => {
      stubProduct({ variants: twoVariants });
      const user = userEvent.setup();
      renderApp('/products/dragon?ref=mail');

      await user.click(await screen.findByRole('radio', { name: 'Large' }));

      await waitFor(() => {
        expect(location()).toBe('/products/dragon?ref=mail&variant=DRG-L REPLACE');
      });
    });
  });
});
