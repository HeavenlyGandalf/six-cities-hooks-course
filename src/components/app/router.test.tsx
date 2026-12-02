import {checkAuth} from '../../store/user/thunks';
import {authInfo} from '../../mocks/user';
import {sessionEnded} from '../../store/user/session';
import {createStore} from '../../store/store';
import {createAPI} from '../../services/api';
import {mockOfferApi} from '../../mocks/mock-offer-api';
import {fillOffers} from '../../store/offers/offers';
import {changeCity} from '../../store/city/city';
import {offers} from '../../mocks/offers';
import * as React from 'react';
import {act, cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {createMemoryRouter, type DataRouter, type RouteObject} from 'react-router';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {AppRoute, DEFAULT_CITY} from '../../const';
import {fullOffers} from '../../mocks/offer';
import type * as RouterDom from 'react-router/dom';
import App from './app';
import {createAppRoutes} from './router';

const transitionProbe = vi.hoisted(() => ({
  activeTypes: null as string[] | null,
  routerUpdates: [] as {pathname: string; types: string[]}[],
}));

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof React>();
  const overrides = {
    startTransition: (scope: () => void | Promise<void>) => {
      actual.startTransition(() => {
        const previous = transitionProbe.activeTypes;
        transitionProbe.activeTypes = previous ?? [];
        try {
          return scope();
        } finally {
          transitionProbe.activeTypes = previous;
        }
      });
    },
    addTransitionType: vi.fn((type: string) => {
      transitionProbe.activeTypes?.push(type);
      actual.addTransitionType(type);
    }),

  };
  return {...actual, ...overrides, default: {...actual, ...overrides}};
});

vi.mock('react-router/dom', async (importOriginal) => {
  const actual = await importOriginal<typeof RouterDom>();
  return {
    ...actual,
    RouterProvider: (props: Parameters<typeof actual.RouterProvider>[0]) => {
      const router = React.useMemo(() => new Proxy(props.router, {
        get(target, property, receiver) {
          if (property === 'subscribe') {
            return (listener: Parameters<DataRouter['subscribe']>[0]) => target.subscribe((state, options) => {
              transitionProbe.routerUpdates.push({pathname: state.location.pathname, types: [...transitionProbe.activeTypes ?? []]});
              listener(state, options);
            });
          }
          const value: unknown = Reflect.get(target, property, receiver);
          return value;
        },
      }), [props.router]);
      return <actual.RouterProvider {...props} router={router} />;
    },
  };
});

const [offer] = fullOffers;

function renderRoute(route: string, routes: RouteObject[] = createAppRoutes()) {
  const router = createMemoryRouter(routes, {initialEntries: [route]});
  const api = createAPI();
  mockOfferApi(api);
  const store = createStore(api);
  store.dispatch(sessionEnded());
  store.dispatch(fillOffers(offers));
  render(<App router={router} store={store} />);
  return router;
}

describe('App routes', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders the main page at /', () => {
    renderRoute(AppRoute.Main);

    expect(screen.getByRole('heading', {level: 2})).toHaveTextContent(`places to stay in ${DEFAULT_CITY}`);
    expect(screen.getAllByRole('article').length).toBeGreaterThan(0);
  });

  it('renders the login page at /login for a guest', () => {
    renderRoute(AppRoute.Login);

    expect(screen.getByRole('heading', {level: 1, name: 'Sign in'})).toBeInTheDocument();
  });

  it('redirects a guest from /favorites to /login', () => {
    const router = renderRoute(AppRoute.Favorites);

    expect(router.state.location.pathname).toBe(AppRoute.Login);
    expect(router.state.historyAction).toBe('REPLACE');
    expect(screen.getByRole('heading', {level: 1, name: 'Sign in'})).toBeInTheDocument();
  });

  it('renders the offer page from the server', async () => {
    renderRoute(`${AppRoute.Offer}/${offer.id}`);

    expect(await screen.findByRole('heading', {level: 1, name: offer.title})).toBeInTheDocument();
    expect(document.title).toBe(`Six Cities - ${offer.title}`);
  });

  it.each(['/offer/unknown', '/abc'])('renders the 404 page at %s', async (route) => {
    renderRoute(route);

    expect(await screen.findByRole('heading', {level: 1, name: '404 Not Found'})).toBeInTheDocument();
  });

  it('opens an offer by its card title without reloading the document', async () => {
    const user = userEvent.setup();
    const router = renderRoute(AppRoute.Main);

    await user.click(screen.getByRole('link', {name: offer.title}));

    expect(router.state.location.pathname).toBe(`${AppRoute.Offer}/${offer.id}`);
    expect(await screen.findByRole('heading', {level: 1, name: offer.title})).toBeInTheDocument();
  });

  it('scrolls to the top when an offer opens from a card', async () => {
    const user = userEvent.setup();
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    renderRoute(AppRoute.Main);
    scrollTo.mockClear();

    await user.click(screen.getByRole('link', {name: offer.title}));

    expect(scrollTo).toHaveBeenCalledWith(0, 0);
  });

  it('goes to the main page by the logo', async () => {
    const user = userEvent.setup();
    const router = renderRoute('/abc');

    await user.click(screen.getAllByRole('link', {name: 'Шесть городов - на главную'})[0]);

    expect(router.state.location.pathname).toBe(AppRoute.Main);
  });

  it('shows the error screen when a route throws', () => {
    // React и роутер пишут пойманную ошибку в консоль; в тесте этот вывод не нужен.
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    function BrokenPage(): never {
      throw new Error('Render failed');
    }
    const [root] = createAppRoutes();
    const routes: RouteObject[] = [
      {path: root.path, errorElement: root.errorElement, children: [{index: true, element: <BrokenPage />}]},
    ];

    renderRoute(AppRoute.Main, routes);

    expect(screen.getByRole('alert')).toHaveTextContent('Server is unavailable');
    expect(screen.getByRole('button', {name: 'Try again'})).toBeInTheDocument();
  });
});


describe('transition navigation with the data router', () => {
  it('types forward, backward and forward again while preserving offer data', async () => {
    const addType = vi.mocked(React.addTransitionType).mockClear();
    const router = renderRoute(AppRoute.Main);
    await act(() => router.navigate(`${AppRoute.Offer}/${offer.id}`));
    expect(addType).toHaveBeenLastCalledWith('forward');
    expect(await screen.findByRole('heading', {level: 1, name: offer.title})).toBeInTheDocument();
    await act(() => router.navigate(-1));
    await waitFor(() => {
      expect(addType).toHaveBeenLastCalledWith('backward');
    });
    expect(await screen.findByRole('heading', {level: 2, name: new RegExp(DEFAULT_CITY)})).toHaveTextContent(DEFAULT_CITY);
    await act(() => router.navigate(1));
    await waitFor(() => expect(screen.getByRole('heading', {level: 1, name: offer.title})).toBeInTheDocument());
    expect(addType).toHaveBeenLastCalledWith('forward');
    expect(await screen.findByRole('heading', {level: 1, name: offer.title})).toBeInTheDocument();
    addType.mockClear();
  });

  it('schedules POP router state in the transition that carries its direction', async () => {
    const router = renderRoute(AppRoute.Main);
    await act(() => router.navigate(`${AppRoute.Offer}/${offer.id}`));
    transitionProbe.routerUpdates = [];
    await act(() => router.navigate(-1));
    await waitFor(() => {
      expect(transitionProbe.routerUpdates.at(-1)).toEqual({pathname: '/', types: ['backward']});
    });
    await act(() => router.navigate(1));
    await waitFor(() => {
      expect(transitionProbe.routerUpdates.at(-1)).toEqual({pathname: `${AppRoute.Offer}/${offer.id}`, types: ['forward']});
    });
  });

  it('does not type query updates and converges on the last city', async () => {
    const addType = vi.mocked(React.addTransitionType).mockClear();
    const router = renderRoute(AppRoute.Main);
    await act(() => router.navigate('/?q=beautiful', {replace: true}));
    expect(addType).not.toHaveBeenCalled();
    const user = userEvent.setup();
    await user.click(screen.getByRole('link', {name: 'Paris'}));
    await user.click(screen.getByRole('link', {name: 'Cologne'}));
    expect(screen.getByRole('heading', {name: 'No places to stay available'})).toBeInTheDocument();
    expect(screen.getByRole('link', {name: 'Cologne'})).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText('We could not find any property available at the moment in Cologne')).toBeInTheDocument();
    expect(addType).toHaveBeenLastCalledWith('forward');
    addType.mockClear();
    await user.click(screen.getByRole('link', {name: 'Cologne'}));
    expect(addType).not.toHaveBeenCalled();
    expect(router.state.location.search).toBe('?q=beautiful');
    addType.mockClear();
  });

  it('keeps the last batched city consistent with Redux, selection and cards', () => {
    const store = createStore();
    store.dispatch(sessionEnded());
    store.dispatch(fillOffers(offers));
    store.dispatch(changeCity('Cologne'));
    const router = createMemoryRouter(createAppRoutes(), {initialEntries: ['/']});
    render(<App router={router} store={store} />);

    act(() => {
      fireEvent.click(screen.getByRole('link', {name: 'Paris'}));
      fireEvent.click(screen.getByRole('link', {name: 'Brussels'}));
      fireEvent.click(screen.getByRole('link', {name: 'Paris'}));
    });

    expect(store.getState().city.city).toBe('Paris');
    expect(screen.getByRole('link', {name: 'Paris'})).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', {name: 'Brussels'})).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('heading', {level: 2})).toHaveTextContent(`${String(offers.length)} places to stay in Paris`);
    expect(screen.getAllByRole('article')).toHaveLength(offers.length);
    for (const item of offers) {
      expect(screen.getByRole('link', {name: item.title})).toBeInTheDocument();
    }
  });

  it('keeps query REPLACE, PUSH and POP urgent after returning from an offer', async () => {
    const addType = vi.mocked(React.addTransitionType).mockClear();
    const router = renderRoute(AppRoute.Main);
    await act(() => router.navigate(`${AppRoute.Offer}/${offer.id}`));
    await act(() => router.navigate(-1));
    await screen.findByRole('searchbox');
    addType.mockClear();
    transitionProbe.routerUpdates = [];

    await act(() => router.navigate('/?q=Wood', {replace: true}));
    expect(screen.getByRole('searchbox')).toHaveValue('Wood');
    expect(screen.getAllByRole('article')).toHaveLength(1);
    await act(() => router.navigate('/?q=Canal&sort=price-asc'));
    expect(screen.getByRole('searchbox')).toHaveValue('Canal');
    expect(screen.getByRole('button', {name: 'Sort by Price: low to high'})).toBeInTheDocument();
    await act(() => router.navigate(-1));
    expect(screen.getByRole('searchbox')).toHaveValue('Wood');
    expect(screen.getByRole('button', {name: 'Sort by Popular'})).toBeInTheDocument();
    await act(() => router.navigate(1));
    expect(screen.getByRole('searchbox')).toHaveValue('Canal');
    expect(addType).not.toHaveBeenCalled();
    expect(transitionProbe.routerUpdates).toHaveLength(4);
    expect(transitionProbe.routerUpdates.every(({types}) => types.length === 0)).toBe(true);
  });


  it('delivers pathname POP after the native event task', async () => {
    const router = renderRoute(AppRoute.Main);
    await act(() => router.navigate(`${AppRoute.Offer}/${offer.id}`));
    await screen.findByRole('heading', {level: 1, name: offer.title});
    vi.useFakeTimers();
    try {
      transitionProbe.routerUpdates = [];
      await act(() => router.navigate(-1));
      expect(transitionProbe.routerUpdates).toEqual([]);
      expect(screen.getByRole('heading', {level: 1, name: offer.title})).toBeInTheDocument();
      await act(() => vi.runOnlyPendingTimersAsync());
      expect(transitionProbe.routerUpdates.at(-1)).toEqual({pathname: '/', types: ['backward']});
      expect(screen.getByRole('heading', {level: 2})).toHaveTextContent(DEFAULT_CITY);
    } finally {
      vi.useRealTimers();
    }
  });

  it('cancels a pending POP when a newer navigation arrives', async () => {
    const router = renderRoute(AppRoute.Main);
    await act(() => router.navigate(`${AppRoute.Offer}/${offer.id}`));
    await screen.findByRole('heading', {level: 1, name: offer.title});
    vi.useFakeTimers();
    try {
      transitionProbe.routerUpdates = [];
      await act(() => router.navigate(-1));
      await act(() => router.navigate('/login'));
      expect(screen.getByRole('heading', {level: 1, name: 'Sign in'})).toBeInTheDocument();
      await act(() => vi.runOnlyPendingTimersAsync());
      expect(transitionProbe.routerUpdates.map(({pathname}) => pathname)).toEqual(['/login']);
      expect(screen.getByRole('heading', {level: 1, name: 'Sign in'})).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('cancels a pending POP when RouterProvider unsubscribes', async () => {
    const router = renderRoute(AppRoute.Main);
    await act(() => router.navigate(`${AppRoute.Offer}/${offer.id}`));
    await screen.findByRole('heading', {level: 1, name: offer.title});
    vi.useFakeTimers();
    try {
      transitionProbe.routerUpdates = [];
      await act(() => router.navigate(-1));
      cleanup();
      await act(() => vi.runOnlyPendingTimersAsync());
      expect(transitionProbe.routerUpdates).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });

});

it('waits on a direct favorites visit and stays there when startup authentication succeeds', async () => {
  const api = createAPI();
  mockOfferApi(api).onGet('/favorite').reply(200, offers.filter((item) => item.isFavorite));
  const store = createStore(api);
  store.dispatch(fillOffers(offers));
  store.dispatch(checkAuth.pending('startup', undefined));
  const router = createMemoryRouter(createAppRoutes(), {initialEntries: ['/favorites']});
  render(<App router={router} store={store} />);
  expect(screen.getByRole('status')).toHaveClass('loader');
  expect(screen.queryByRole('link', {name: 'Sign in'})).not.toBeInTheDocument();
  await act(async () => {
    await Promise.resolve();
    store.dispatch(checkAuth.fulfilled(authInfo, 'startup', undefined));
  });
  expect(router.state.location.pathname).toBe('/favorites');
  expect(await screen.findByRole('heading', {name: 'Saved listing'})).toBeInTheDocument();
  expect(screen.getByRole('button', {name: 'Sign out'})).toBeInTheDocument();
});

it('redirects the authenticated login visitor through the connected guest route', async () => {
  const store = createStore();
  store.dispatch(sessionEnded());
  store.dispatch(fillOffers(offers));
  const router = createMemoryRouter(createAppRoutes(), {initialEntries: ['/login']});
  render(<App router={router} store={store} />);
  await act(async () => {
    await Promise.resolve();
    store.dispatch(checkAuth.pending('startup', undefined));
    store.dispatch(checkAuth.fulfilled(authInfo, 'startup', undefined));
  });
  expect(router.state.location.pathname).toBe('/');
  expect(screen.getByText(authInfo.email)).toBeInTheDocument();
});
