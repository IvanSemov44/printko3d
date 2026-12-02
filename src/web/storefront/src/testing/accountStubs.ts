import { screen } from '@testing-library/react';
import { categoriesFixture, settingsFixture, stubNetwork } from './renderApp';

export const CUSTOMER = {
  email: 'buyer@example.test',
  displayName: 'Test Buyer',
  emailConfirmed: false,
  hasPassword: true,
  linkedProviders: [],
};

export type AccountResponder = (url: string, init?: RequestInit) => Response | Promise<Response>;

export function stub(account?: AccountResponder) {
  return stubNetwork({
    settings: () => Response.json(settingsFixture()),
    categories: () => Response.json(categoriesFixture()),
    ...(account === undefined ? {} : { account }),
  });
}

export function bodyOf(init: RequestInit | undefined): unknown {
  return typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined;
}

export function location(): string {
  return screen.getByTestId('location').textContent;
}

/** Every address the page goes through from now on, also one that is left right away. */
export function recordLocations(): string[] {
  const visited: string[] = [];
  new MutationObserver(() => {
    visited.push(location());
  }).observe(screen.getByTestId('location'), {
    characterData: true,
    childList: true,
    subtree: true,
  });
  return visited;
}
