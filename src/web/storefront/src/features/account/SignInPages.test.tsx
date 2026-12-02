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
    'signs in also a buyer who left $path before the answer',
    async ({ path, button, otherPage, fields }) => {
      let answer: (response: Response) => void = () => undefined;
      const login = vi.fn(() => new Promise<Response>((resolve) => (answer = resolve)));
      stubSignIn(login);
      renderApp(path);
      await sendForm(fields, button);
      await waitFor(() => {
        expect(login).toHaveBeenCalled();
      });

      const content = within(await findContent());
      await userEvent.setup().click(content.getByRole('link', { name: otherPage }));
      expect(await screen.findByRole('heading', { name: otherPage })).toBeVisible();
      answer(Response.json(CUSTOMER));

      expect(await screen.findByRole('heading', { name: 'Моят профил' })).toBeVisible();
    },
  );

  it.each([401, 500])('accepts the registration when the sign-in fails with %i', async (status) => {
    stubSignIn(() => Response.json({}, { status }));
    renderApp('/account/register');

    await sendForm(FILLED, 'Регистрирай се');

    expect(await screen.findByRole('status')).toHaveTextContent('Заявката е приета');
    expect(screen.queryByRole('alert')).toBeNull();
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
    'keeps the error of the server on $path when the next try is not sent',
    async ({ path, button, fields }) => {
      stub(() => Response.json({}, { status: 429 }));
      renderApp(path);
      await sendForm(fields, button);
      expect(await screen.findByRole('alert')).toBeVisible();

      await userEvent.setup().clear(screen.getByLabelText('Парола'));
      await sendForm({}, button);

      expect(screen.getByLabelText('Парола')).toBeInvalid();
      expect(screen.getByRole('alert')).toHaveTextContent('Твърде много опити');
    },
  );
});
