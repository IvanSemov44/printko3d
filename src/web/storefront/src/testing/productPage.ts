import { screen } from '@testing-library/react';
import {
  categoriesFixture,
  findContent,
  productDetailsFixture,
  settingsFixture,
  stubNetwork,
  variantFixture,
} from './renderApp';

export const IMAGE_BASE = 'http://img.test';

export function stub(
  product: (slug: string) => Response | Promise<Response>,
  options: { settings?: Record<string, unknown>; config?: Record<string, unknown> } = {},
) {
  return stubNetwork({
    settings: () => Response.json(settingsFixture(options.settings)),
    categories: () => Response.json(categoriesFixture()),
    product,
    config: options.config,
  });
}

export function stubProduct(
  overrides: Record<string, unknown> = {},
  options: Parameters<typeof stub>[1] = {},
) {
  return stub(() => Response.json(productDetailsFixture(overrides)), options);
}

export function location(): string {
  return screen.getByTestId('location').textContent;
}

export async function findMain(): Promise<HTMLElement> {
  return findContent();
}

export async function findOffer(): Promise<HTMLElement> {
  await screen.findByRole('heading', { level: 1 });
  // The offer is a polite live region without a role of its own.
  const offer = document.querySelector('[aria-live]');
  if (!(offer instanceof HTMLElement)) {
    throw new Error('No live region with the price');
  }
  return offer;
}

export const twoVariants = [
  variantFixture({ id: 'v1', sku: 'DRG-S', name: 'Small', price: 1250, sortOrder: 1 }),
  variantFixture({ id: 'v2', sku: 'DRG-L', name: 'Large', price: 2400, sortOrder: 2 }),
];
