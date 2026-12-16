import type { AdminCategory, AdminProduct, AdminVariant } from '@storefront/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { vi } from 'vitest';
import { ProductFormPage } from '../features/products/ProductFormPage';
import { ProductListPage } from '../features/products/ProductListPage';
import { createQueryClient } from '../queryClient';
import { product, variant } from './productData';

export const PRODUCTS = '/api/v1/admin/products';
export const CATEGORIES = '/api/v1/admin/categories';
export const SETTINGS = '/api/v1/store-settings';

interface Call {
  method: string;
  url: string;
  body: unknown;
}

/** A small API in memory: it keeps the products and their versions and answers with the codes of the real one. */
export function fakeApi(initialProducts: AdminProduct[], initialCategories: AdminCategory[]) {
  const server = {
    products: initialProducts.map((item) => structuredClone(item)),
    categories: initialCategories,
    calls: [] as Call[],
  };
  const problem = (status: number, code: string) => Response.json({ code }, { status });
  const byName = () => [...server.products].sort((a, b) => a.name.localeCompare(b.name));

  const listItem = (item: AdminProduct) => {
    const active = item.variants.filter((v) => v.isActive);
    return {
      id: item.id,
      name: item.name,
      slug: item.slug,
      categoryId: item.categoryId,
      categoryName: server.categories.find((c) => c.id === item.categoryId)?.name ?? '',
      status: item.status,
      fulfilmentType: item.fulfilmentType,
      variantCount: item.variants.length,
      minPrice: active.length === 0 ? null : Math.min(...active.map((v) => v.price)),
      totalStock:
        item.fulfilmentType === 'InStock'
          ? active.reduce((sum, v) => sum + (v.stockQuantity ?? 0), 0)
          : null,
      version: item.version,
    };
  };

  const fetchMock = vi.fn((rawUrl: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    const [url = '', query = ''] = rawUrl.split('?');
    const params = new URLSearchParams(query);
    const parsed: unknown = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    const body = (parsed ?? {}) as Record<string, unknown> & { version?: number };
    server.calls.push({ method, url: rawUrl, body: parsed });
    const json = (value: unknown, status = 200) =>
      Promise.resolve(Response.json(value, { status }));
    const fail = (status: number, code: string) => Promise.resolve(problem(status, code));

    if (url === SETTINGS) {
      return json({ defaultCurrency: 'EUR', defaultLocale: 'bg' });
    }
    if (url === CATEGORIES) {
      return json(server.categories);
    }
    if (url === PRODUCTS && method === 'GET') {
      let rows = byName();
      const status = params.get('status');
      const categoryId = params.get('categoryId');
      const search = params.get('search');
      if (status) {
        rows = rows.filter((item) => item.status === status);
      }
      if (categoryId) {
        rows = rows.filter((item) => item.categoryId === categoryId);
      }
      if (search) {
        rows = rows.filter((item) => item.name.toLowerCase().includes(search.toLowerCase()));
      }
      const page = Number(params.get('page'));
      const pageSize = Number(params.get('pageSize'));
      return json({
        items: rows.slice((page - 1) * pageSize, page * pageSize).map(listItem),
        page,
        pageSize,
        totalCount: rows.length,
        totalPages: Math.ceil(rows.length / pageSize),
      });
    }
    if (url === PRODUCTS && method === 'POST') {
      if (server.products.some((item) => item.slug === body.slug)) {
        return fail(409, 'product.slug_taken');
      }
      const created = product(`new-${String(server.products.length)}`, body);
      server.products.push(created);
      return json(created, 201);
    }

    const match =
      /^\/api\/v1\/admin\/products\/([^/]+)(?:\/(status|variants)(?:\/([^/]+)(?:\/(active|move))?)?)?$/.exec(
        url,
      );
    const item = server.products.find((candidate) => candidate.id === match?.[1]);
    if (!match || !item) {
      return fail(404, 'product.not_found');
    }
    const part = match.at(2);
    const variantId = match.at(3);
    const action = match.at(4);

    if (method === 'GET' && part === undefined) {
      return json(item);
    }
    if (part === undefined && method === 'PUT') {
      if (body.version !== item.version) {
        return fail(409, 'product.version_conflict');
      }
      if (server.products.some((other) => other.id !== item.id && other.slug === body.slug)) {
        return fail(409, 'product.slug_taken');
      }
      const stock = (body.variantStock ?? {}) as Record<string, number>;
      if (body.fulfilmentType === 'InStock' && item.fulfilmentType === 'MadeToOrder') {
        if (item.variants.some((v) => !(v.id in stock))) {
          return fail(400, 'validation.failed');
        }
        item.variants.forEach((v) => {
          v.stockQuantity = stock[v.id] ?? 0;
        });
      }
      if (body.fulfilmentType === 'MadeToOrder' && item.fulfilmentType === 'InStock') {
        item.variants.forEach((v) => {
          v.stockQuantity = null;
        });
      }
      const fields = { ...body };
      delete fields.version;
      delete fields.variantStock;
      Object.assign(item, fields, { version: item.version + 1 });
      return json(item);
    }
    if (part === 'status') {
      if (body.version !== item.version) {
        return fail(409, 'product.version_conflict');
      }
      if (body.status === 'Published' && !item.variants.some((v) => v.isActive)) {
        return fail(409, 'product.cannot_publish_without_active_variant');
      }
      item.status = body.status as AdminProduct['status'];
      item.version += 1;
      return json(item);
    }
    if (part === 'variants' && variantId === undefined && method === 'POST') {
      const taken = server.products.some((other) => other.variants.some((v) => v.sku === body.sku));
      if (taken) {
        return fail(409, 'variant.sku_taken');
      }
      item.variants.push(
        variant(`v-${String(item.variants.length + 1)}`, body as Partial<AdminVariant>),
      );
      return json(item, 201);
    }
    const target = item.variants.find((v) => v.id === variantId);
    if (!target) {
      return fail(404, 'variant.not_found');
    }
    if (action === 'active') {
      const isActive = body.isActive as boolean;
      if (
        !isActive &&
        item.status === 'Published' &&
        item.variants.filter((v) => v.isActive).length === 1
      ) {
        return fail(409, 'variant.last_active');
      }
      target.isActive = isActive;
      return json(item);
    }
    if (action === 'move') {
      const ordered = [...item.variants].sort((a, b) => a.sortOrder - b.sortOrder);
      const index = ordered.indexOf(target);
      const targetIndex = body.direction === 'Up' ? index - 1 : index + 1;
      const other = targetIndex >= 0 ? ordered.at(targetIndex) : undefined;
      if (other) {
        ordered[index] = other;
        ordered[targetIndex] = target;
      }
      ordered.forEach((v, position) => {
        v.sortOrder = position;
      });
      item.variants = ordered;
      return json(item);
    }
    if (method === 'PUT') {
      if (
        server.products.some((other) =>
          other.variants.some((v) => v.id !== target.id && v.sku === body.sku),
        )
      ) {
        return fail(409, 'variant.sku_taken');
      }
      Object.assign(target, body);
      return json(item);
    }
    return fail(404, 'x');
  });
  vi.stubGlobal('fetch', fetchMock);
  return {
    server,
    writes: () => server.calls.filter((call) => call.method !== 'GET'),
    gets: (prefix: string) =>
      server.calls.filter((call) => call.method === 'GET' && call.url.startsWith(prefix)),
  };
}

function LocationProbe() {
  const location = useLocation();
  return <p data-testid="location">{`${location.pathname}${location.search}`}</p>;
}

export function renderAt(path: string) {
  return render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="products" element={<ProductListPage />} />
          <Route path="products/new" element={<ProductFormPage />} />
          <Route path="products/:id" element={<ProductFormPage />} />
        </Routes>
        <LocationProbe />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

export function type(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

export function click(name: string) {
  fireEvent.click(screen.getByRole('button', { name }));
}
