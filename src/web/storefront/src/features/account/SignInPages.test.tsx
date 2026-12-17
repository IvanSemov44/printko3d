import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { bodyOf, CUSTOMER, location, recordLocations, stub } from '../../testing/accountStubs';
import { findContent, renderApp } from '../../testing/renderApp';

/** The two forms that sign the buyer in. The email has hard spaces around it: the field itself removes the usual ones. */
const SIGN_IN_FORMS: {
  path: string;
  button: string;
  otherPage: string;
  fields: Record<string, string>;
  sent: unknown[];
}[] = [
  {
    path: '/account/login',
    button: 'Влез',
    otherPage: 'Регистрация',
    fields: { Имейл: '\u00a0buyer@example.test\u00a0', Парола: '  a made-up password  ' },
    sent: [
      [
        '/api/v1/account/login',
        { email: 'buyer@example.test', password: '  a made-up password  ' },
      ],
    ],
  },
  {
    path: '/account/register',
    button: 'Регистрирай се',
    otherPage: 'Вход',
    fields: {
      Име: '  Test Buyer  ',
      Имейл: '\u00a0buyer@example.test\u00a0',
      Парола: '  a made-up password  ',
    },
    sent: [
      [
        '/api/v1/account/register',
        { name: 'Test Buyer', email: 'buyer@example.test', password: '  a made-up password  ' },
      ],
      [
        '/api/v1/account/login',
        { email: 'buyer@example.test', password: '  a made-up password  ' },
      ],
    ],
  },
];

const FILLED = { Име: 'Test Buyer', Имейл: 'buyer@example.test', Парола: 'a made-up password' };

/** Nobody is signed in for the server all along, so a buyer on the page can only come from the answer to the sign-in. */
function stubSignIn(login: () => Response | Promise<Response>) {
  return stub((url) => {
    if (url.endsWith('/register')) {
      return new Response(null, { status: 202 });
    }
    return url.endsWith('/login') ? login() : Response.json({}, { status: 401 });
  });
}

async function sendForm(fields: Record<string, string>, button: string) {
  const user = userEvent.setup();
  const send = await screen.findByRole('button', { name: button });
  for (const [label, text] of Object.entries(fields)) {
    await user.type(screen.getByLabelText(label), text);
  }
  await user.click(send);
}

describe('the sign-in and the registration of a buyer', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('signs in with the email and the password, and opens the profile', async () => {
    const fetchMock = stub((url) =>
      url.endsWith('/login') ? Response.json(CUSTOMER) : Response.json({}, { status: 401 }),
    );
    const user = userEvent.setup();
    renderApp('/account/login');

    await user.type(await screen.findByLabelText('Имейл'), 'buyer@example.test');
    await user.type(screen.getByLabelText('Парола'), 'a made-up password');
    await user.click(screen.getByRole('button', { name: 'Влез' }));

    await waitFor(() => {
      expect(location()).toContain('/account PUSH');
    });
    const call = fetchMock.mock.calls.find(([url]) => url === '/api/v1/account/login');
    expect(bodyOf(call?.[1])).toEqual({
      email: 'buyer@example.test',
      password: 'a made-up password',
    });
    expect(new Headers(call?.[1]?.headers).get('X-Requested-With')).toBe('XMLHttpRequest');
  });

  it('says one thing for a wrong email and a wrong password', async () => {
    stub(() => Response.json({ code: 'auth.invalid_credentials' }, { status: 401 }));
    const user = userEvent.setup();
    renderApp('/account/login');

    await user.type(await screen.findByLabelText('Имейл'), 'buyer@example.test');
    await user.type(screen.getByLabelText('Парола'), 'not the password');
    await user.click(screen.getByRole('button', { name: 'Влез' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Грешен имейл или парола.');
    expect(location()).toContain('/account/login');
  });

  it('does not send an empty form, and focuses the first field with a problem', async () => {
    const fetchMock = stub();
    const user = userEvent.setup();
    renderApp('/account/login');

    await user.click(await screen.findByRole('button', { name: 'Влез' }));

    expect(screen.getByLabelText('Имейл')).toHaveFocus();
    expect(screen.getByLabelText('Имейл')).toHaveAccessibleDescription('Въведи имейл адрес.');
    expect(fetchMock.mock.calls.some(([url]) => url === '/api/v1/account/login')).toBe(false);
  });

  it('registers and signs the new buyer in', async () => {
    const fetchMock = stub((url) => {
      if (url.endsWith('/register')) {
        return new Response(null, { status: 202 });
      }
      return url.endsWith('/login') ? Response.json(CUSTOMER) : Response.json({}, { status: 401 });
    });
    const user = userEvent.setup();
    renderApp('/account/register');

    await user.type(await screen.findByLabelText('Име'), 'Test Buyer');
    await user.type(screen.getByLabelText('Имейл'), 'buyer@example.test');
    await user.type(screen.getByLabelText('Парола'), 'a made-up password');
    await user.click(screen.getByRole('button', { name: 'Регистрирай се' }));

    await waitFor(() => {
      expect(location()).toContain('/account PUSH');
    });
    const call = fetchMock.mock.calls.find(([url]) => url === '/api/v1/account/register');
    expect(bodyOf(call?.[1])).toEqual({
      email: 'buyer@example.test',
      password: 'a made-up password',
      name: 'Test Buyer',
    });
  });

  it('gives the same answer for an address that has an account, when the password does not open it', async () => {
    stub((url) =>
      url.endsWith('/register')
        ? new Response(null, { status: 202 })
        : Response.json({ code: 'auth.invalid_credentials' }, { status: 401 }),
    );
    const user = userEvent.setup();
    renderApp('/account/register');

    await user.type(await screen.findByLabelText('Име'), 'Test Buyer');
    await user.type(screen.getByLabelText('Имейл'), 'buyer@example.test');
    await user.type(screen.getByLabelText('Парола'), 'a made-up password');
    await user.click(screen.getByRole('button', { name: 'Регистрирай се' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Заявката е приета');
  });

  it('refuses a short password before it asks the server', async () => {
    const fetchMock = stub();
    const user = userEvent.setup();
    renderApp('/account/register');

    await user.type(await screen.findByLabelText('Име'), 'Test Buyer');
    await user.type(screen.getByLabelText('Имейл'), 'buyer@example.test');
    await user.type(screen.getByLabelText('Парола'), 'short');
    await user.click(screen.getByRole('button', { name: 'Регистрирай се' }));

    expect(screen.getByLabelText('Парола')).toHaveAccessibleDescription(
      'Поне 12 знака. Паролата е твърде кратка.',
    );
    expect(fetchMock.mock.calls.some(([url]) => url === '/api/v1/account/register')).toBe(false);
  });

  it.each(SIGN_IN_FORMS)(
    'keeps the buyer, reads the cart again and opens the profile after $path',
    async ({ path, button, fields, sent }) => {
      const fetchMock = stubSignIn(() => Response.json(CUSTOMER));
      const cartReads = () =>
        fetchMock.mock.calls.filter(([url]) => url.startsWith('/api/v1/cart')).length;
      renderApp(path);
      await waitFor(() => {
        expect(cartReads()).toBe(1);
      });
      const visited = recordLocations();

      await sendForm(fields, button);

      expect(await screen.findByRole('heading', { name: 'Моят профил' })).toBeVisible();
      await waitFor(() => {
        expect(cartReads()).toBe(2);
      });
      expect(visited).toEqual(['/account PUSH']);
      const posts = fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST');
      expect(posts.map(([url, init]) => [url, bodyOf(init)])).toEqual(sent);
    },
  );

  it.each(SIGN_IN_FORMS)(
    'signs in a buyer who left $path before the answer, and leaves them where they went',
    async ({ path, button, otherPage, fields }) => {
      let answer: (response: Response) => void = () => undefined;
      const login = vi.fn(() => new Promise<Response>((resolve) => (answer = resolve)));
      const fetchMock = stubSignIn(login);
      const cartReads = () =>
        fetchMock.mock.calls.filter(([url]) => url.startsWith('/api/v1/cart')).length;
      renderApp(path);
      await sendForm(fields, button);
      await waitFor(() => {
        expect(login).toHaveBeenCalled();
      });

      const content = within(await findContent());
      await userEvent.setup().click(content.getByRole('link', { name: otherPage }));
      expect(await screen.findByRole('heading', { name: otherPage })).toBeVisible();
      const cartReadsBefore = cartReads();
      const visited = recordLocations();
      answer(Response.json(CUSTOMER));

      expect(await screen.findByRole('link', { name: 'Профил' })).toBeVisible();
      await waitFor(() => {
        expect(cartReads()).toBeGreaterThan(cartReadsBefore);
      });
      expect(screen.getByRole('heading', { name: otherPage })).toBeVisible();
      expect(visited).toEqual([]);
    },
  );

  it('accepts the registration when the sign-in is refused with 401, and says nothing more', async () => {
    stubSignIn(() => Response.json({}, { status: 401 }));
    renderApp('/account/register');

    await sendForm(FILLED, 'Регистрирай се');

    expect(await screen.findByRole('status')).toHaveTextContent('Заявката е приета');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(location()).toBe('/account/register POP');
  });

  it.each<[string, () => Response | Promise<Response>, string]>([
    [
      '500',
      () => Response.json({}, { status: 500 }),
      'Не успяхме да те впишем веднага. Влез от страницата за вход.',
    ],
    ['429', () => Response.json({}, { status: 429 }), 'Твърде много опити'],
    [
      'no connection',
      () => Promise.reject(new TypeError('Failed to fetch')),
      'Не успяхме да те впишем веднага. Влез от страницата за вход.',
    ],
  ])(
    'accepts the registration, says that the sign-in did not work and reads the buyer again: %s',
    async (_, login, message) => {
      const fetchMock = stubSignIn(login);
      const reads = (start: string) =>
        fetchMock.mock.calls.filter(([url]) => url.startsWith(start)).length;
      renderApp('/account/register');
      await waitFor(() => {
        expect(reads('/api/v1/account/me')).toBeGreaterThan(0);
        expect(reads('/api/v1/cart')).toBeGreaterThan(0);
      });
      const buyerReadsBefore = reads('/api/v1/account/me');
      const cartReadsBefore = reads('/api/v1/cart');

      await sendForm(FILLED, 'Регистрирай се');

      expect(await screen.findByRole('status')).toHaveTextContent('Заявката е приета');
      expect(screen.getByRole('alert')).toHaveTextContent(message);
      expect(within(await findContent()).getByRole('link', { name: 'Вход' })).toBeVisible();
      await waitFor(() => {
        expect(reads('/api/v1/account/me')).toBeGreaterThan(buyerReadsBefore);
        expect(reads('/api/v1/cart')).toBeGreaterThan(cartReadsBefore);
      });
      expect(location()).toBe('/account/register POP');
    },
  );

  it('opens the profile when the sign-in after the registration worked but its answer got lost', async () => {
    let signedIn = false;
    stub((url) => {
      if (url.endsWith('/register')) {
        return new Response(null, { status: 202 });
      }
      if (url.endsWith('/login')) {
        // The server signs the buyer in, and the answer does not reach the shop.
        signedIn = true;
        return Response.json({}, { status: 500 });
      }
      return signedIn ? Response.json(CUSTOMER) : Response.json({}, { status: 401 });
    });
    renderApp('/account/register');

    await sendForm(FILLED, 'Регистрирай се');

    expect(await screen.findByRole('heading', { name: 'Моят профил' })).toBeVisible();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(location()).toContain('/account PUSH');
  });

  it('says that the sign-in did not work when another buyer is still the one signed in', async () => {
    const other = { ...CUSTOMER, email: 'someone-else@example.test' };
    stub((url) => {
      if (url.endsWith('/register')) {
        return new Response(null, { status: 202 });
      }
      return url.endsWith('/login') ? Response.json({}, { status: 500 }) : Response.json(other);
    });
    renderApp('/account/register');

    await sendForm(FILLED, 'Регистрирай се');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Не успяхме да те впишем веднага. Влез от страницата за вход.',
    );
    expect(location()).toBe('/account/register POP');
  });

  it('says why a registration was refused, and does not try to sign in', async () => {
    const fetchMock = stub(() => Response.json({}, { status: 429 }));
    renderApp('/account/register');

    await sendForm(FILLED, 'Регистрирай се');

    expect(await screen.findByRole('alert')).toHaveTextContent('Твърде много опити');
    expect(fetchMock.mock.calls.some(([url]) => url.endsWith('/login'))).toBe(false);
  });

  it.each([
    ['/account/login', { Имейл: 'buyer@example.test' }, 'Влез', 'Парола'],
    ['/account/register', {}, 'Регистрирай се', 'Име'],
    ['/account/register', { Име: 'Test Buyer' }, 'Регистрирай се', 'Имейл'],
    ['/account/register', { ...FILLED, Парола: 'short' }, 'Регистрирай се', 'Парола'],
  ])('focuses the first field with a problem: %s, %o', async (path, fields, button, focused) => {
    const fetchMock = stub();
    renderApp(path);

    await sendForm(fields, button);

    expect(screen.getByLabelText(focused)).toHaveFocus();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false);
  });

  it.each(SIGN_IN_FORMS)(
    'keeps the error of a field on $path while the buyer types, until the next try',
    async ({ path, button }) => {
      const fetchMock = stub();
      renderApp(path);
      await sendForm({}, button);
      const email = screen.getByLabelText('Имейл');
      expect(email).toBeInvalid();

      await userEvent.setup().type(email, 'buyer@example.test');

      expect(email).toBeInvalid();
      expect(screen.getByText('Въведи имейл адрес.')).toBeVisible();
      expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false);
    },
  );

  it.each(SIGN_IN_FORMS)(
    'shows only the error of the field on $path when the next try after an error of the server is not sent',
    async ({ path, button, fields }) => {
      stub(() => Response.json({}, { status: 429 }));
      renderApp(path);
      await sendForm(fields, button);
      expect(await screen.findByRole('alert')).toHaveTextContent('Твърде много опити');

      await userEvent.setup().clear(screen.getByLabelText('Парола'));
      await sendForm({}, button);

      expect(screen.getByLabelText('Парола')).toBeInvalid();
      expect(screen.queryByRole('alert')).toBeNull();
    },
  );

  it.each(SIGN_IN_FORMS)(
    'shows no error of the server on $path while the next try after it is still waiting for an answer',
    async ({ path, button, fields }) => {
      let posts = 0;
      stub((_, init) => {
        if (init?.method !== 'POST') {
          return Response.json({}, { status: 401 });
        }
        posts += 1;
        return posts === 1
          ? Response.json({}, { status: 429 })
          : new Promise<Response>(() => undefined);
      });
      renderApp(path);
      await sendForm(fields, button);
      expect(await screen.findByRole('alert')).toHaveTextContent('Твърде много опити');

      await sendForm({}, button);

      expect(await screen.findByRole('button', { name: /…$/ })).toBeDisabled();
      expect(screen.queryByRole('alert')).toBeNull();
    },
  );

  it.each<[string, Record<string, string>, () => Promise<void>]>([
    [
      'a wrong password',
      { Имейл: FILLED.Имейл, Парола: FILLED.Парола },
      async () => {
        expect(await screen.findByText('Грешен имейл или парола.')).toBeVisible();
        expect(screen.getAllByRole('alert')).toHaveLength(1);
      },
    ],
    [
      'an empty form',
      {},
      async () => {
        expect(await screen.findByLabelText('Имейл')).toBeInvalid();
        expect(screen.queryByRole('alert')).toBeNull();
      },
    ],
  ])(
    'shows only the message of the try with a password after a failed provider: %s',
    async (_, fields, expectTheTry) => {
      stub(() => Response.json({ code: 'auth.invalid_credentials' }, { status: 401 }));
      renderApp('/account/login?error=external_failed');
      const providerMessage = 'Входът през външния доставчик не стана. Опитай пак.';
      expect(await screen.findByRole('alert')).toHaveTextContent(providerMessage);

      await sendForm(fields, 'Влез');

      await expectTheTry();
      expect(screen.queryByText(providerMessage)).toBeNull();
      // Gone from the address too, so it does not come back when the page is opened again.
      expect(location()).toBe('/account/login REPLACE');
    },
  );

  it.each<[string, Record<string, string>, () => Promise<unknown>]>([
    [
      'a wrong password',
      { Имейл: FILLED.Имейл, Парола: FILLED.Парола },
      () => screen.findByText('Грешен имейл или парола.'),
    ],
    [
      'an empty form',
      {},
      () =>
        waitFor(() => {
          expect(screen.getByLabelText('Имейл')).toBeInvalid();
        }),
    ],
  ])(
    'keeps the advice to link the provider after a try with a password: %s',
    async (_, fields, theTry) => {
      stub(() => Response.json({ code: 'auth.invalid_credentials' }, { status: 401 }));
      renderApp('/account/login?error=account_exists');
      const advice = 'Вече има акаунт с този имейл.';
      expect(await screen.findByRole('alert')).toHaveTextContent(advice);

      await sendForm(fields, 'Влез');
      await theTry();

      expect(screen.getByText(advice, { exact: false })).toBeVisible();
      expect(location()).toBe('/account/login?error=account_exists POP');
    },
  );

  it('leaves an unknown reason in the address after a try, as nothing was shown for it', async () => {
    stub(() => Response.json({ code: 'auth.invalid_credentials' }, { status: 401 }));
    renderApp('/account/login?error=made-up-reason');

    await sendForm({ Имейл: FILLED.Имейл, Парола: FILLED.Парола }, 'Влез');

    expect(await screen.findByText('Грешен имейл или парола.')).toBeVisible();
    expect(location()).toBe('/account/login?error=made-up-reason POP');
  });
});
