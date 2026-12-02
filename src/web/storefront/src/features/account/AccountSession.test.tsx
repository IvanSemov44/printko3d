import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter, useLocation, useNavigationType } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { orderFixture } from '../../testing/orderFixture';
import { categoriesFixture, settingsFixture, stubNetwork } from '../../testing/renderApp';

const BUYER_A = {
  email: 'buyer-a@example.test',
  displayName: 'Test Buyer A',
  emailConfirmed: true,
  hasPassword: true,
  linkedProviders: [],
};

const BUYER_B = { ...BUYER_A, email: 'buyer-b@example.test', displayName: 'Test Buyer B' };

const ORDER_OF_A = 12345678;
const ORDER_OF_A_NAME = 'PR-12345678';
const ORDER_OF_A_PATH = '/account/orders/12345678';

type AccountResponder = (url: string, init?: RequestInit) => Response | Promise<Response>;

function stub(account: AccountResponder) {
  return stubNetwork({
    settings: () => Response.json(settingsFixture()),
    categories: () => Response.json(categoriesFixture()),
    account,
  });
}

/** An answer that does not come until the test gives it. */
function later() {
  let answer: (response: Response) => void = () => undefined;
  const response = new Promise<Response>((resolve) => {
    answer = resolve;
  });
  return { response, answer };
}

function LocationProbe() {
  const location = useLocation();
  const navigationType = useNavigationType();
  return (
    <div hidden data-testid="location">
      {`${location.pathname}${location.search} ${navigationType}`}
    </div>
  );
}

/**
 * Like `renderApp`, with links outside the shop: following one is a visitor who types the address in the same tab,
 * without a reload.
 */
function renderSession(initialPath: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialPath]}>
        <App />
        <LocationProbe />
        <Link to={ORDER_OF_A_PATH}>test: the order of A</Link>
        <Link to="/account/orders">test: the orders</Link>
        <Link to="/account/login">test: the sign-in</Link>
        <Link to="/account/register">test: the registration</Link>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return queryClient;
}

/** Every address the page goes through from now on, also one that is left right away. */
function recordLocations(): string[] {
  const visited: string[] = [];
  const probe = screen.getByTestId('location');
  new MutationObserver(() => {
    visited.push(probe.textContent);
  }).observe(probe, { characterData: true, childList: true, subtree: true });
  return visited;
}

/**
 * A server where A is signed in with one order, and B signs in with the form. Any other answer about orders never
 * comes: the test looks at the page while it is on the way. With `lostSignInAnswer` the server signs B in, but the
 * answer to the sign-in is a 500; with `lostBuyerAnswer` also the next question about the buyer gets no answer.
 */
function stubTwoBuyers({ lostSignInAnswer = false, lostBuyerAnswer = false } = {}) {
  let signedIn: typeof BUYER_A | null = BUYER_A;
  let loseBuyerAnswer = false;
  const fetchMock = stub((url, init) => {
    if (url.endsWith('/me') && loseBuyerAnswer) {
      loseBuyerAnswer = false;
      return Promise.reject(new TypeError('Failed to fetch'));
    }
    if (url.endsWith('/me')) {
      return signedIn === null
        ? Response.json({ code: 'auth.unauthenticated' }, { status: 401 })
        : Response.json(signedIn);
    }
    if (init?.method === 'POST' && url.endsWith('/logout')) {
      signedIn = null;
      return new Response(null, { status: 204 });
    }
    if (init?.method === 'POST' && url.endsWith('/register')) {
      return new Response(null, { status: 202 });
    }
    if (init?.method === 'POST' && url.endsWith('/login')) {
      signedIn = BUYER_B;
      loseBuyerAnswer = lostBuyerAnswer;
      return lostSignInAnswer ? Response.json({}, { status: 500 }) : Response.json(BUYER_B);
    }
    if (signedIn !== BUYER_A) {
      return new Promise<Response>(() => undefined);
    }
    return url.includes('/orders/')
      ? Response.json(orderFixture({ number: ORDER_OF_A }))
      : Response.json({
          items: [
            {
              number: ORDER_OF_A,
              status: 'Paid',
              currency: 'EUR',
              total: 3600,
              itemCount: 2,
              createdAt: '2026-11-13T10:00:00+00:00',
            },
          ],
          page: 1,
          pageSize: 10,
          totalCount: 1,
          totalPages: 1,
        });
  });
  const ordersAsked = () =>
    fetchMock.mock.calls.filter(([url]) => url.startsWith('/api/v1/account/orders')).length;
  const endSession = () => {
    signedIn = null;
  };
  return { ordersAsked, endSession };
}

type User = ReturnType<typeof userEvent.setup>;

/** From any page of A, out through the profile. */
async function signOut(user: User) {
  await user.click(await screen.findByRole('link', { name: 'Профил' }));
  await user.click(await screen.findByRole('button', { name: 'Изход' }));
  await screen.findByRole('link', { name: 'Вход' });
}

/** The sign-in form, already open, up to the profile of B. */
async function signInAsB(user: User) {
  await user.type(await screen.findByLabelText('Имейл'), BUYER_B.email);
  await user.type(screen.getByLabelText('Парола'), 'a made-up password');
  await user.click(screen.getByRole('button', { name: 'Влез' }));
  await screen.findByRole('heading', { name: 'Моят профил' });
}

/** From a page of A to the profile of B, all in the same tab: out through the profile, in through the form. */
async function signOutAndSignInAsB(user: User) {
  await signOut(user);
  await user.click(screen.getByRole('link', { name: 'Вход' }));
  await signInAsB(user);
}

/** Opens the orders with a click and waits until they are asked for: what is on the page then is not their answer. */
async function openOrdersWith(user: User, link: string, ordersAsked: () => number) {
  const asked = ordersAsked();
  await user.click(screen.getByRole('link', { name: link }));
  await waitFor(() => {
    expect(ordersAsked()).toBe(asked + 1);
  });
}

describe('the cache when a buyer signs in and out', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('does not show the orders of the buyer before to the next buyer in the same tab', async () => {
    const { ordersAsked } = stubTwoBuyers();
    const user = userEvent.setup();
    renderSession('/account/orders');
    expect(await screen.findByRole('link', { name: ORDER_OF_A_NAME })).toBeVisible();

    await signOutAndSignInAsB(user);
    await openOrdersWith(user, 'Моите поръчки', ordersAsked);

    expect(screen.queryByText(ORDER_OF_A_NAME)).not.toBeInTheDocument();
  });

  it('does not show an order of the buyer before to the next buyer in the same tab', async () => {
    const { ordersAsked } = stubTwoBuyers();
    const user = userEvent.setup();
    renderSession(ORDER_OF_A_PATH);
    expect(await screen.findByText(ORDER_OF_A_NAME)).toBeVisible();

    await signOutAndSignInAsB(user);
    await openOrdersWith(user, 'test: the order of A', ordersAsked);

    expect(screen.queryByText(ORDER_OF_A_NAME)).not.toBeInTheDocument();
  });

  it('does not show the orders of the buyer to whoever opens them after the sign-out', async () => {
    const { ordersAsked } = stubTwoBuyers();
    const user = userEvent.setup();
    renderSession('/account/orders');
    expect(await screen.findByRole('link', { name: ORDER_OF_A_NAME })).toBeVisible();

    await signOut(user);
    await openOrdersWith(user, 'test: the orders', ordersAsked);

    expect(screen.queryByText(ORDER_OF_A_NAME)).not.toBeInTheDocument();
  });

  it('does not show the orders of the buyer before to the next buyer when the session of the first ran out', async () => {
    const { ordersAsked, endSession } = stubTwoBuyers();
    const user = userEvent.setup();
    renderSession('/account/orders');
    expect(await screen.findByRole('link', { name: ORDER_OF_A_NAME })).toBeVisible();

    // No sign-out: the cookie of A ended on the server, and the tab still knows A.
    endSession();
    await user.click(screen.getByRole('link', { name: 'test: the sign-in' }));
    await signInAsB(user);
    await openOrdersWith(user, 'Моите поръчки', ordersAsked);

    expect(screen.queryByText(ORDER_OF_A_NAME)).not.toBeInTheDocument();
  });

  it.each([
    ['the answer to the sign-in got lost', { lostSignInAnswer: true }],
    [
      'also the next answer about the buyer got lost',
      { lostSignInAnswer: true, lostBuyerAnswer: true },
    ],
  ])(
    'does not show the orders of the buyer before to a buyer who registered when %s',
    async (_, lost) => {
      const { ordersAsked } = stubTwoBuyers(lost);
      const user = userEvent.setup();
      renderSession('/account/orders');
      expect(await screen.findByRole('link', { name: ORDER_OF_A_NAME })).toBeVisible();

      // A is still signed in and registers B in the same tab; the server signs B in, the shop does not hear it.
      await user.click(screen.getByRole('link', { name: 'test: the registration' }));
      await user.type(await screen.findByLabelText('Име'), BUYER_B.displayName);
      await user.type(screen.getByLabelText('Имейл'), BUYER_B.email);
      await user.type(screen.getByLabelText('Парола'), 'a made-up password');
      await user.click(screen.getByRole('button', { name: 'Регистрирай се' }));
      await waitFor(() => {
        expect(screen.queryByRole('button', { name: 'Регистрирай се' })).toBeNull();
      });
      await openOrdersWith(user, 'test: the orders', ordersAsked);

      expect(screen.queryByText(ORDER_OF_A_NAME)).not.toBeInTheDocument();
    },
  );

  it('keeps the buyer who signed in when an older question about the buyer is answered later', async () => {
    const me = later();
    stub((url) => {
      if (url.endsWith('/login')) {
        return Response.json(BUYER_B);
      }
      return url.endsWith('/me') ? me.response : Response.json({}, { status: 401 });
    });
    const user = userEvent.setup();
    const queryClient = renderSession('/account/login');
    await user.type(await screen.findByLabelText('Имейл'), BUYER_B.email);
    await user.type(screen.getByLabelText('Парола'), 'a made-up password');
    const visited = recordLocations();

    await user.click(screen.getByRole('button', { name: 'Влез' }));
    expect(await screen.findByRole('heading', { name: 'Моят профил' })).toBeVisible();
    // The question was sent when the page opened, before the sign-in, and the server did not know the buyer then.
    me.answer(Response.json({ code: 'auth.unauthenticated' }, { status: 401 }));
    await waitFor(() => {
      expect(queryClient.isFetching({ queryKey: ['customer'] })).toBe(0);
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(screen.getByRole('heading', { name: 'Моят профил' })).toBeVisible();
    expect(visited).toEqual(['/account PUSH']);
  });
});
