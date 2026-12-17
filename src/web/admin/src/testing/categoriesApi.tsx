import type { AdminCategory } from '@storefront/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { vi } from 'vitest';
import { CategoryFormPage } from '../features/categories/CategoryFormPage';
import { CategoryListPage } from '../features/categories/CategoryListPage';
import { createQueryClient } from '../queryClient';

export const BASE = '/api/v1/admin/categories';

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

interface Call {
  method: string;
  url: string;
  body: unknown;
}

/** A small API in memory: it keeps the rows and their versions, and answers 409 for a stale version or a taken slug. */
export function fakeApi(initial: AdminCategory[]) {
  const server = { rows: initial.map((row) => ({ ...row })), calls: [] as Call[] };

  const problem = (status: number, code: string) => Response.json({ code }, { status });
  const ordered = () =>
    [...server.rows].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));

  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    const parsed: unknown = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    const body = (parsed ?? {}) as Record<string, unknown> & { version?: number };
    server.calls.push({ method, url, body: parsed });

    if (url === BASE && method === 'GET') {
      return Promise.resolve(Response.json(ordered()));
    }
    if (url === BASE && method === 'POST') {
      if (server.rows.some((row) => row.slug === body.slug)) {
        return Promise.resolve(problem(409, 'category.slug_taken'));
      }
      const created = category(`new-${String(server.rows.length)}`, body);
      server.rows.push(created);
      return Promise.resolve(Response.json(created, { status: 201 }));
    }

    const match = /^\/api\/v1\/admin\/categories\/([^/]+)(?:\/(\w+))?$/.exec(url);
    const row = server.rows.find((item) => item.id === match?.[1]);
    if (!match || !row) {
      return Promise.resolve(problem(404, 'category.not_found'));
    }
    if (body.version !== row.version) {
      return Promise.resolve(problem(409, 'category.version_conflict'));
    }
    const action = match[2];
    if (method === 'PUT') {
      if (server.rows.some((item) => item.id !== row.id && item.slug === body.slug)) {
        return Promise.resolve(problem(409, 'category.slug_taken'));
      }
      Object.assign(row, body, { version: row.version + 1 });
      return Promise.resolve(Response.json(row));
    }
    if (action === 'activate' || action === 'deactivate') {
      row.isActive = action === 'activate';
      row.version += 1;
      return Promise.resolve(Response.json(row));
    }
    if (action === 'move') {
      const siblings = ordered().filter((item) => item.parentId === row.parentId);
      const index = siblings.indexOf(row);
      const target = body.direction === 'Up' ? index - 1 : index + 1;
      const other = target >= 0 ? siblings.at(target) : undefined;
      if (other) {
        siblings[index] = other;
        siblings[target] = row;
      }
      siblings.forEach((item, position) => {
        if (item.sortOrder !== position) {
          item.sortOrder = position;
          item.version += 1;
        }
      });
      return Promise.resolve(Response.json(ordered()));
    }
    return Promise.resolve(problem(404, 'x'));
  });
  vi.stubGlobal('fetch', fetchMock);
  return {
    server,
    writes: () => server.calls.filter((call) => call.method !== 'GET'),
  };
}

export function renderAt(path: string) {
  return render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="categories" element={<CategoryListPage />} />
          <Route path="categories/new" element={<CategoryFormPage />} />
          <Route path="categories/:id" element={<CategoryFormPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/** Fills a field like a person: chooses the option of a list, or clears the field and types the value. */
export async function type(label: string, value: string) {
  const user = userEvent.setup();
  const field = screen.getByLabelText(label);
  if (field instanceof HTMLSelectElement) {
    await user.selectOptions(field, value);
    return;
  }
  await user.clear(field);
  if (value !== '') {
    await user.type(field, value);
  }
}

export const FIGURES = category('figures', {
  name: 'Фигури',
  slug: 'figuri',
  sortOrder: 0,
  version: 3,
});
export const DRAGONS = category('dragons', {
  name: 'Дракони',
  slug: 'dragoni',
  parentId: 'figures',
  productCount: 5,
  version: 4,
});
export const TOYS = category('toys', {
  name: 'Играчки',
  slug: 'igrachki',
  sortOrder: 1,
  version: 2,
});
export const OLD = category('old', {
  name: 'Стари',
  slug: 'stari',
  sortOrder: 2,
  isActive: false,
  version: 6,
});
