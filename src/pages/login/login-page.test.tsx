import userEvent from '@testing-library/user-event';
import MockAdapter from 'axios-mock-adapter';
import {APIRoute, AuthStatus, CITIES, DEFAULT_CITY} from '../../const';
import {authInfo} from '../../mocks/user';
import {dropToken} from '../../services/token';
import {createAPI} from '../../services/api';
import {createStore} from '../../store/store';
import {sessionEnded} from '../../store/user/session';
import {createEvent, fireEvent, screen, waitFor} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {renderWithRouter} from '../../mocks/render-with-router';
import LoginPage from './login-page';

afterEach(dropToken);
afterEach(() => {
  vi.restoreAllMocks();
});

describe('Explore city navigation', () => {
  function setupExplore() {
    vi.spyOn(Math, 'random').mockReturnValue(CITIES.indexOf('Amsterdam') / CITIES.length);
    const store = createStore();
    store.dispatch(sessionEnded());
    renderWithRouter(<LoginPage />, {store});
    return {store, link: screen.getByRole('link', {name: 'Explore Amsterdam'})};
  }

  it.each([{ctrlKey: true}, {metaKey: true}, {shiftKey: true}, {altKey: true}, {button: 1}])(
    'preserves the current tab city for a browser-handled click %j', (options) => {
      const {store, link} = setupExplore();
      fireEvent.click(link, options);
      expect(store.getState().city.city).toBe(DEFAULT_CITY);
    },
  );

  it('preserves the current city when navigation was cancelled', () => {
    const {store, link} = setupExplore();
    const event = createEvent.click(link);
    event.preventDefault();
    fireEvent(link, event);
    expect(store.getState().city.city).toBe(DEFAULT_CITY);
  });

  it('selects the advertised city for an ordinary click', () => {
    const {store, link} = setupExplore();
    fireEvent.click(link);
    expect(store.getState().city.city).toBe('Amsterdam');
  });
});

it('sends the credentials entered in the form and authenticates after success', async () => {
  const api = createAPI();
  const mock = new MockAdapter(api);
  const email = 'form.user@example.com';
  const password = 'test-password1';
  mock.onPost(APIRoute.Login).reply(200, {...authInfo, email});
  mock.onGet(APIRoute.Offers).reply(200, []);
  const store = createStore(api);
  store.dispatch(sessionEnded());
  renderWithRouter(<LoginPage />, {store});
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('E-mail'), email);
  await user.type(screen.getByLabelText('Password'), password);
  await user.click(screen.getByRole('button', {name: 'Sign in'}));
  await waitFor(() => {
    expect(store.getState().user.authStatus).toBe(AuthStatus.Auth);
  });
  expect(mock.history.post[0].data).toBe(JSON.stringify({email, password}));
  expect(store.getState().user.profile?.email).toBe(email);
  mock.restore();
});

describe('LoginPage', () => {
  it('sets the Login tab title', () => {
    renderWithRouter(<LoginPage />);

    expect(document.title).toBe('Six Cities - Login');
  });

  it('renders a clean sign in form', () => {
    renderWithRouter(<LoginPage />);

    expect(screen.getByRole('heading', {level: 1, name: 'Sign in'})).toBeInTheDocument();
    expect(screen.getByLabelText('E-mail')).toHaveAttribute('type', 'email');
    const password = screen.getByLabelText('Password');
    expect(password).toHaveAttribute('type', 'password');
    expect(password).toHaveValue('');
    expect(password).not.toHaveClass('field--error');
    expect(password).toHaveAttribute('aria-invalid', 'false');
    expect(password).toHaveAccessibleDescription('Password must contain at least one letter and one digit');
    expect(screen.getByRole('button', {name: 'Sign in'})).toHaveAttribute('type', 'submit');
  });

  it('shows the guest header with Sign in marked as current', () => {
    renderWithRouter(<LoginPage />);

    expect(screen.getByRole('link', {name: 'Sign in'})).toHaveAttribute('aria-current', 'page');
    expect(screen.queryByRole('link', {name: 'Sign out'})).not.toBeInTheDocument();
  });

  it('links the city to the main page', () => {
    renderWithRouter(<LoginPage />);

    expect(screen.getByRole('link', {name: /^Explore /})).toHaveAttribute('href', '/');
  });
});

it('rejects invalid fields without sending a request, then keeps fields on a server failure', async () => {
  const api = createAPI();
  const mock = new MockAdapter(api);
  mock.onPost(APIRoute.Login).reply(503);
  const store = createStore(api);
  store.dispatch(sessionEnded());
  renderWithRouter(<LoginPage />, {store});
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', {name: 'Sign in'}));
  expect(screen.getByLabelText('E-mail')).toHaveAttribute('aria-invalid', 'true');
  expect(screen.getByLabelText('Password')).toHaveClass('field--error');
  expect(mock.history.post).toHaveLength(0);
  await user.type(screen.getByLabelText('E-mail'), 'guest@example.com');
  await user.type(screen.getByLabelText('Password'), 'secret1');
  await user.click(screen.getByRole('button', {name: 'Sign in'}));
  await waitFor(() => {
    expect(store.getState().notifications).toHaveLength(1);
  });
  expect(screen.getByLabelText('E-mail')).toHaveValue('guest@example.com');
  expect(screen.getByLabelText('Password')).toHaveValue('secret1');
  expect(screen.getByRole('button', {name: 'Sign in'})).toBeEnabled();
  mock.restore();
});

it('blocks duplicate submissions while login is pending and keeps the random city stable', async () => {
  const api = createAPI();
  const mock = new MockAdapter(api);
  mock.onPost(APIRoute.Login).reply(() => new Promise(() => { /* Keep the request pending until cancellation or cleanup. */ }));
  const store = createStore(api);
  store.dispatch(sessionEnded());
  renderWithRouter(<LoginPage />, {store});
  const cityLink = screen.getByRole('link', {name: /^Explore /});
  const city = cityLink.textContent;
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('E-mail'), 'guest@example.com');
  await user.type(screen.getByLabelText('Password'), 'secret1');
  const submit = screen.getByRole('button', {name: 'Sign in'});
  await user.dblClick(submit);
  expect(submit).toBeDisabled();
  expect(submit).toHaveAttribute('aria-busy', 'true');
  expect(submit.querySelector('.spinner--small')).toBeInTheDocument();
  expect(mock.history.post).toHaveLength(1);
  expect(cityLink.textContent).toBe(city);
  await user.click(cityLink);
  expect(city).toContain(store.getState().city.city);
  mock.restore();
});
