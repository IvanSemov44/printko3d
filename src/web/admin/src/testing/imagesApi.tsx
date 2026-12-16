import type { AdminCategory, AdminImage, AdminProduct } from '@storefront/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { vi } from 'vitest';
import { ProductFormPage } from '../features/products/ProductFormPage';
import { createQueryClient } from '../queryClient';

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

export interface Call {
  method: string;
  url: string;
  body: unknown;
}

export interface Refusal {
  status: number;
  code?: string;
}

/**
 * A small API in memory for the images of one product. It keeps the order like the real one: 0, 1, 2..., the first
 * image primary, and a deleted primary image replaced by the first of the rest. `refuseNext` makes the next image
 * call fail once with the given status and code.
 */
export function fakeApi(initial: AdminImage[], options: { imageBaseUrl?: string | null } = {}) {
  const server = {
    product: product(structuredClone(initial)),
    calls: [] as Call[],
    refuseNext: null as Refusal | null,
    nextId: 1,
  };
  const imageBaseUrl = options.imageBaseUrl === undefined ? IMAGE_BASE_URL : options.imageBaseUrl;
  const ordered = () => [...server.product.images].sort((x, y) => x.sortOrder - y.sortOrder);
  const renumber = (list: AdminImage[]) => {
    list.forEach((item, position) => {
      item.sortOrder = position;
    });
    server.product.images = list;
  };

  const fetchMock = vi.fn((rawUrl: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    const isForm = init?.body instanceof FormData;
    const body: unknown =
      typeof init?.body === 'string' ? JSON.parse(init.body) : isForm ? init.body : undefined;
    server.calls.push({ method, url: rawUrl, body });
    const json = (value: unknown, status = 200) =>
      Promise.resolve(Response.json(value, { status }));

    if (rawUrl === '/config.json') {
      return json(imageBaseUrl === null ? { apiUrl: '' } : { apiUrl: '', imageBaseUrl });
    }
    if (rawUrl === '/api/v1/store-settings') {
      return json({ defaultCurrency: 'EUR', defaultLocale: 'bg' });
    }
    if (rawUrl === '/api/v1/admin/categories') {
      return json([CATEGORY]);
    }
    if (rawUrl === BASE) {
      return json(server.product);
    }

    const match =
      /^\/api\/v1\/admin\/products\/p1\/images(?:\/([^/]+)(?:\/(primary|move))?)?$/.exec(rawUrl);
    if (!match) {
      return Promise.resolve(Response.json({ code: 'product.not_found' }, { status: 404 }));
    }
    if (server.refuseNext) {
      const { status, code } = server.refuseNext;
      server.refuseNext = null;
      return json(code ? { code } : {}, status);
    }

    const imageId = match.at(1);
    const action = match.at(2);
    if (imageId === undefined && method === 'POST') {
      const form = body as FormData;
      const id = `new-${String(server.nextId++)}`;
      const altValue = form.get('altText');
      const variantValue = form.get('variantId');
      const variantId = typeof variantValue === 'string' ? variantValue : null;
      server.product.images.push(
        image(id, {
          altText: typeof altValue === 'string' ? altValue : '',
          variantId,
          sortOrder: server.product.images.length,
          isPrimary: server.product.images.length === 0,
        }),
      );
      return json(server.product, 201);
    }
    const target = server.product.images.find((candidate) => candidate.id === imageId);
    if (!target) {
      return json({ code: 'image.not_found' }, 404);
    }
    const input = (body ?? {}) as {
      altText?: string;
      variantId?: string | null;
      direction?: string;
    };

    if (method === 'PUT' && action === 'primary') {
      server.product.images.forEach((item) => {
        item.isPrimary = item === target;
      });
      return json(server.product);
    }
    if (method === 'POST' && action === 'move') {
      const list = ordered();
      const index = list.indexOf(target);
      const targetIndex = input.direction === 'Up' ? index - 1 : index + 1;
      const other = targetIndex >= 0 ? list.at(targetIndex) : undefined;
      if (other) {
        list[index] = other;
        list[targetIndex] = target;
      }
      renumber(list);
      return json(server.product);
    }
    if (method === 'PUT') {
      target.altText = input.altText ?? target.altText;
      target.variantId = input.variantId ?? null;
      return json(server.product);
    }
    if (method === 'DELETE') {
      const rest = ordered().filter((item) => item !== target);
      if (target.isPrimary && rest[0]) {
        rest[0].isPrimary = true;
      }
      renumber(rest);
      // A new version, so a test can tell whether the panel took the product from a GET after the delete.
      server.product.version += 1;
      // Rule 6 of decision 0017: a DELETE answers 204 with no body.
      return Promise.resolve(new Response(null, { status: 204 }));
    }
    return json({}, 404);
  });
  vi.stubGlobal('fetch', fetchMock);
  return {
    server,
    writes: () =>
      server.calls.filter((call) => call.method !== 'GET' && call.url.includes('/images')),
  };
}

export function renderPage() {
  return render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter initialEntries={['/products/p1']}>
        <Routes>
          <Route path="products/:id" element={<ProductFormPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

export async function openSection() {
  renderPage();
  return screen.findByRole('heading', { name: 'Снимки' });
}

export function list() {
  return screen.getByRole('list', { name: 'Снимки на продукта' });
}

export function altTexts(): string[] {
  return within(list())
    .getAllByRole('listitem')
    .map((item) => within(item).getByRole('strong', { hidden: true }).textContent);
}

export function button(name: string) {
  return screen.getByRole('button', { name });
}

export function file(size: number, type: string, name = 'photo.jpg') {
  return new File([new Uint8Array(size)], name, { type });
}

export function choose(selected: File | null) {
  fireEvent.change(screen.getByLabelText('Файл със снимка'), {
    target: { files: selected ? [selected] : [] },
  });
}

export function typeAlt(value: string) {
  fireEvent.change(screen.getByLabelText('Описание на снимката (alt текст)'), {
    target: { value },
  });
}
