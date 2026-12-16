import type { AdminCategory, AdminProduct, AdminVariant } from '@storefront/shared';

/** Data for the product tests of the admin panel. Each helper returns every field the API sends; a test passes only what it needs. */
export function category(id: string, overrides: Partial<AdminCategory> = {}): AdminCategory {
  return {
    id,
    parentId: null,
    name: id,
    slug: id,
    description: null,
    sortOrder: 0,
    isActive: true,
    productCount: 0,
    version: 1,
    ...overrides,
  };
}

export function variant(id: string, overrides: Partial<AdminVariant> = {}): AdminVariant {
  return {
    id,
    sku: id.toUpperCase(),
    name: id,
    price: 1500,
    compareAtPrice: null,
    stockQuantity: 5,
    weightGrams: 100,
    attributes: {},
    isActive: true,
    sortOrder: 0,
    ...overrides,
  };
}

export function product(id: string, overrides: Partial<AdminProduct> = {}): AdminProduct {
  return {
    id,
    categoryId: 'figures',
    name: id,
    slug: id,
    shortDescription: 'Кратко',
    description: 'Дълго',
    fulfilmentType: 'InStock',
    leadTimeDays: null,
    status: 'Draft',
    seoTitle: null,
    seoDescription: null,
    version: 1,
    variants: [],
    images: [],
    ...overrides,
  };
}

export const FIGURES = category('figures', { name: 'Фигури' });
export const DRAGONS = category('dragons', { name: 'Дракони', parentId: 'figures' });
export const HIDDEN = category('hidden', { name: 'Скрити', isActive: false });
export const CATEGORY_LIST = [FIGURES, DRAGONS, HIDDEN];
