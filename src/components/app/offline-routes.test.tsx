import {act, render, screen} from '@testing-library/react';
import {createMemoryRouter, type RouteObject} from 'react-router';
import {afterEach, expect, it, vi} from 'vitest';
import {UiText} from '../../const';
import {createStore} from '../../store/store';
import {sessionEnded} from '../../store/user/session';
import App from './app';
import {createAppRoutes} from './router';

afterEach(() => vi.restoreAllMocks());

it.each(['/login', '/favorites', '/missing'])('keeps one offline banner before page content at %s', (path) => {
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  const store = createStore();
  store.dispatch(sessionEnded());
  const router = createMemoryRouter(createAppRoutes(store), {initialEntries: [path]});
  const {container} = render(<App router={router} store={store} />);
  const banner = screen.getByText(UiText.Offline).closest('[role="status"]');
  expect(container.querySelectorAll('.offline-bar')).toHaveLength(1);
  const page = banner?.closest('.page');
  expect(page).not.toBeNull();
  expect(container.firstElementChild).toBe(page);
  expect(page?.firstElementChild).toBe(banner);
  expect(screen.getByRole('heading', {level: 1})).toBeInTheDocument();
  online.mockReturnValue(true);
  act(() => {
    window.dispatchEvent(new Event('online'));
  });
  expect(screen.queryByText(UiText.Offline)).not.toBeInTheDocument();
});

it('keeps the banner visible while the private route waits for authentication', () => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  const store = createStore();
  const router = createMemoryRouter(createAppRoutes(store), {initialEntries: ['/favorites']});
  const {container} = render(<App router={router} store={store} />);
  expect(container.querySelectorAll('.offline-bar')).toHaveLength(1);
  expect(container.querySelector('.loader')).toBeInTheDocument();
});

it('keeps the banner visible during a pending router loader', () => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  const routes: RouteObject[] = [{
    path: '/',
    loader: () => new Promise(() => { /* pending loader */ }),
    hydrateFallbackElement: <p>Pending route</p>,
    element: <p>Loaded route</p>,
  }];
  const router = createMemoryRouter(routes);
  render(<App router={router} store={createStore()} />);
  expect(screen.getByText('Pending route')).toBeInTheDocument();
  expect(screen.getByText(UiText.Offline)).toBeInTheDocument();
});

it('keeps one banner outside a route error boundary', async () => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const [root] = createAppRoutes(createStore());
  const routes: RouteObject[] = [{
    path: '/',
    loader: () => {
      throw new Error('Route failed');
    },
    errorElement: root.errorElement,
    hydrateFallbackElement: <p>Pending route</p>,
  }];
  const router = createMemoryRouter(routes);
  const {container} = render(<App router={router} store={createStore()} />);
  expect(await screen.findByRole('alert')).toHaveTextContent(UiText.ServerErrorTitle);
  expect(container.querySelectorAll('.offline-bar')).toHaveLength(1);
});
