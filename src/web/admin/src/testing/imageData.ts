import type { AdminCategory, AdminImage, AdminProduct } from '@storefront/shared';

export const BASE = '/api/v1/admin/products/p1';
export const IMAGE_BASE_URL = 'https://media.example.test/bucket';
export const MAX = 5 * 1024 * 1024;

export function image(id: string, overrides: Partial<AdminImage> = {}): AdminImage {
  return {
    id,
    variantId: null,
    storageKey: `products/p1/${id}.jpg`,
    altText: `Снимка ${id}`,
    sortOrder: 0,
    isPrimary: false,
    ...overrides,
  };
}

/** Three images in order, the first one primary. */
export function threeImages(): AdminImage[] {
  return [
    image('a', { altText: 'Отпред', sortOrder: 0, isPrimary: true }),
    image('b', { altText: 'Отзад', sortOrder: 1 }),
    image('c', { altText: 'Отстрани', sortOrder: 2, variantId: 'v2' }),
  ];
}

export function product(images: AdminImage[]): AdminProduct {
  return {
    id: 'p1',
    categoryId: 'figures',
    name: 'Дракон',
    slug: 'drakon',
    shortDescription: 'Кратко',
    description: 'Дълго',
    fulfilmentType: 'InStock',
    leadTimeDays: null,
    status: 'Draft',
    seoTitle: null,
    seoDescription: null,
    version: 1,
    variants: [
      {
        id: 'v1',
        sku: 'V1',
        name: 'Син',
        price: 1500,
        compareAtPrice: null,
        stockQuantity: 5,
        weightGrams: 100,
        attributes: {},
        isActive: true,
        sortOrder: 0,
      },
      {
        id: 'v2',
        sku: 'V2',
        name: 'Червен',
        price: 1500,
        compareAtPrice: null,
        stockQuantity: 5,
        weightGrams: 100,
        attributes: {},
        isActive: true,
        sortOrder: 1,
      },
    ],
    images,
  };
}

export const CATEGORY: AdminCategory = {
  id: 'figures',
  parentId: null,
  name: 'Фигури',
  slug: 'figures',
  description: null,
  sortOrder: 0,
  isActive: true,
  productCount: 1,
  version: 1,
};
