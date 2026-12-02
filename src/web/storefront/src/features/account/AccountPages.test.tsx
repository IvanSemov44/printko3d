import { defaultScheduler, notifyManager } from '@tanstack/react-query';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { findAccessibilityViolations } from '../../testing/axe';
import {
  categoriesFixture,
  findContent,
  renderApp,
  settingsFixture,
  stubNetwork,
} from '../../testing/renderApp';

const CUSTOMER = {
  email: 'buyer@example.test',
  displayName: 'Test Buyer',
  emailConfirmed: false,
  hasPassword: true,
  linkedProviders: [],
};

type AccountResponder = (url: string, init?: RequestInit) => Response | Promise<Response>;

function stub(account?: AccountResponder) {
  return stubNetwork({
    settings: () => Response.json(settingsFixture()),
    categories: () => Response.json(categoriesFixture()),
    ...(account === undefined ? {} : { account }),
  });
}

function bodyOf(init: RequestInit | undefined): unknown {
  return typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined;
}

function location(): string {
  return screen.getByTestId('location').textContent;
}

/** Every address the page goes through from now on, also one that is left right away. */
function recordLocations(): string[] {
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

describe('the account of a buyer', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    notifyManager.setScheduler(defaultScheduler);
  });

  it('shows "Вход" in the header to a visitor and "Профил" to a signed-in buyer', async () => {
    stub();
    const { unmount } = renderApp('/');
    expect(await screen.findByRole('link', { name: 'Вход' })).toHaveAttribute(
      'href',
      '/account/login',
    );
    unmount();

    stub(() => Response.json(CUSTOMER));
    renderApp('/');
    expect(await screen.findByRole('link', { name: 'Профил' })).toHaveAttribute('href', '/account');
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

  it('sends a visitor from the profile to the sign-in', async () => {
    stub();
    renderApp('/account');

    await waitFor(() => {
      expect(location()).toContain('/account/login');
    });
  });

  it('shows the profile, and changes the password', async () => {
    const fetchMock = stub((url) =>
      url.endsWith('/change-password')
        ? new Response(null, { status: 204 })
        : Response.json(CUSTOMER),
    );
    const user = userEvent.setup();
    renderApp('/account');

    expect(await screen.findByRole('heading', { level: 1, name: 'Моят профил' })).toBeVisible();
    expect(screen.getByText('Test Buyer')).toBeVisible();
    expect(screen.getByText('Имейлът ти още не е потвърден.')).toBeVisible();
    await user.type(screen.getByLabelText('Сегашна парола'), 'a made-up password');
    await user.type(screen.getByLabelText('Нова парола'), 'another made-up password');
    await user.click(screen.getByRole('button', { name: 'Смени паролата' }));

    expect(await screen.findByText('Паролата е сменена.')).toBeVisible();
    const call = fetchMock.mock.calls.find(([url]) => url === '/api/v1/account/change-password');
    expect(bodyOf(call?.[1])).toEqual({
      currentPassword: 'a made-up password',
      newPassword: 'another made-up password',
    });
  });

  it('says that the current password is wrong', async () => {
    stub((url) =>
      url.endsWith('/change-password')
        ? Response.json({ code: 'account.current_password_wrong' }, { status: 422 })
        : Response.json(CUSTOMER),
    );
    const user = userEvent.setup();
    renderApp('/account');

    await user.type(await screen.findByLabelText('Сегашна парола'), 'wrong wrong wrong');
    await user.type(screen.getByLabelText('Нова парола'), 'another made-up password');
    await user.click(screen.getByRole('button', { name: 'Смени паролата' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Сегашната парола не е вярна.');
  });

  it.each([
    { currentPassword: '', password: '', focused: 'Сегашна парола' },
    { currentPassword: 'a made-up password', password: 'short', focused: 'Нова парола' },
  ])(
    'does not send a password change with a problem, and focuses "$focused"',
    async ({ currentPassword, password, focused }) => {
      const fetchMock = stub(() => Response.json(CUSTOMER));
      const user = userEvent.setup();
      renderApp('/account');

      const current = await screen.findByLabelText('Сегашна парола');
      if (currentPassword !== '') {
        await user.type(current, currentPassword);
      }
      if (password !== '') {
        await user.type(screen.getByLabelText('Нова парола'), password);
      }
      await user.click(screen.getByRole('button', { name: 'Смени паролата' }));

      expect(screen.getByLabelText(focused)).toHaveFocus();
      expect(fetchMock.mock.calls.some(([url]) => url.endsWith('/change-password'))).toBe(false);
    },
  );

  it('empties the fields when the password is changed', async () => {
    stub((url) =>
      url.endsWith('/change-password')
        ? new Response(null, { status: 204 })
        : Response.json(CUSTOMER),
    );
    const user = userEvent.setup();
    renderApp('/account');

    await user.type(await screen.findByLabelText('Сегашна парола'), 'a made-up password');
    await user.type(screen.getByLabelText('Нова парола'), 'another made-up password');
    await user.click(screen.getByRole('button', { name: 'Смени паролата' }));

    expect(await screen.findByText('Паролата е сменена.')).toBeVisible();
    expect(screen.getByLabelText('Сегашна парола')).toHaveValue('');
    expect(screen.getByLabelText('Нова парола')).toHaveValue('');
  });

  it('signs out and goes to the home page', async () => {
    const fetchMock = stub((url, init) =>
      init?.method === 'POST' && url.endsWith('/logout')
        ? new Response(null, { status: 204 })
        : Response.json(CUSTOMER),
    );
    const user = userEvent.setup();
    renderApp('/account');

    await user.click(await screen.findByRole('button', { name: 'Изход' }));

    await waitFor(() => {
      expect(location()).toMatch(/^\/ PUSH/);
    });
    expect(fetchMock.mock.calls.some(([url]) => url === '/api/v1/account/logout')).toBe(true);
  });

  it.each([
    { answer: 'the server agrees', status: 204 },
    { answer: 'the server fails', status: 500 },
  ])(
    'forgets the buyer and reads the cart again after a sign-out when $answer',
    async ({ status }) => {
      let answerSignOut: (response: Response) => void = () => undefined;
      const signOutAnswer = new Promise<Response>((resolve) => {
        answerSignOut = resolve;
      });
      const fetchMock = stub((url) =>
        url.endsWith('/logout') ? signOutAnswer : Response.json(CUSTOMER),
      );
      const cartReads = () =>
        fetchMock.mock.calls.filter(([url]) => url.startsWith('/api/v1/cart')).length;
      const user = userEvent.setup();
      renderApp('/account');

      const button = await screen.findByRole('button', { name: 'Изход' });
      await waitFor(() => {
        expect(cartReads()).toBe(1);
      });
      // A change of the cache reaches the page at once, so a buyer cleared too soon is always seen, not by chance.
      notifyManager.setScheduler(queueMicrotask);
      const visited = recordLocations();
      await user.click(button);
      await waitFor(() => {
        expect(button).toBeDisabled();
      });
      answerSignOut(new Response(null, { status }));

      expect(await screen.findByRole('link', { name: 'Вход' })).toBeVisible();
      await waitFor(() => {
        expect(cartReads()).toBe(2);
      });
      // A buyer cleared too soon would be sent through the sign-in page.
      await waitFor(() => {
        expect(visited).toEqual(['/ PUSH']);
      });
    },
  );

  it('has no accessibility violations on the three pages', async () => {
    stub(() => Response.json(CUSTOMER));
    for (const path of ['/account', '/account/login', '/account/register']) {
      const { unmount } = renderApp(path);
      await findContent();
      await screen.findByRole('heading', { level: 1 });
      expect(await findAccessibilityViolations()).toEqual([]);
      unmount();
    }
  });
});
