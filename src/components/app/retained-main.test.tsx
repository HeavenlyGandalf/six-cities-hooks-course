import {DEBOUNCE_DELAY_MS, PAGE_SIZE} from '../../course-parameters';
import {act, fireEvent, render, screen, waitFor} from '@testing-library/react';
import type {ReactNode} from 'react';
import type * as React from 'react';
import {transitionName} from '../../utils/view-transition';
import {Provider} from 'react-redux';
import {createMemoryRouter} from 'react-router';
import {RouterProvider} from 'react-router/dom';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import {NavigationRouterContext} from '../../contexts/navigation-router-context';
import {createStore} from '../../store/store';
import {changeCity, saveCatalogSnapshot} from '../../store/city/city';
import {fillOffers} from '../../store/offers/offers';
import {fetchOffers} from '../../store/offers/api-actions';
import {sessionEnded} from '../../store/user/session';
import {offers} from '../../mocks/offers';
import {installIntersectionObserver, MockIntersectionObserver} from '../../mocks/intersection-observer';
import {installMatchMedia, TestWidth} from '../../mocks/match-media';
import ScrollManager from '../scroll-manager/scroll-manager';
import RetainedMain from './retained-main';

// Only expose transition names; Activity and all its effect semantics stay real.
vi.mock('react', async (importOriginal) => ({
  ...await importOriginal<typeof React>(),
  ViewTransition: ({name, children}: {name?: string; children?: ReactNode}) => <div data-transition-name={name}>{children}</div>,
}));

vi.mock('../map/map', () => ({default: () => <div data-testid="map" />}));

function mount(entry = '/?sort=price-asc&q=') {
  const store = createStore();
  store.dispatch(sessionEnded());
  store.dispatch(fillOffers(Array.from({length: PAGE_SIZE * 4}, (_, index) => ({...offers[0], id: `offer-${String(index)}`, title: `Flat ${String(index)}`, city: {...offers[0].city, name: 'Paris'}}))));
  const router = createMemoryRouter([{
    path: '/', element: <><ScrollManager /><RetainedMain /></>, children: [
      {index: true, element: null},
      {path: '*', element: <><title>Other page</title><h1>Other page</h1></>},
    ],
  }], {initialEntries: [entry]});
  render(<Provider store={store}><NavigationRouterContext value={router}><RouterProvider router={router} /></NavigationRouterContext></Provider>);
  return {router, store};
}

beforeEach(() => {
  installMatchMedia(TestWidth.Desktop);
  installIntersectionObserver();
  vi.stubGlobal('scrollY', 0);
  vi.spyOn(window, 'scrollTo').mockImplementation((_x, y) => {
    if (typeof y === 'number') {
      vi.stubGlobal('scrollY', y);
    }
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('reveals the same main DOM, draft, three portions and window position', async () => {
  const {router} = mount();
  for (let page = 0; page < 2; page++) {
    act(() => MockIntersectionObserver.instances.at(-1)?.intersect());
  }
  expect(screen.getAllByRole('article')).toHaveLength(PAGE_SIZE * 3);
  const search = screen.getByRole('searchbox');
  const card = screen.getAllByRole('article')[0];
  fireEvent.change(search, {target: {value: 'unfinished draft'}});
  vi.stubGlobal('scrollY', 640);
  const oldObserver = MockIntersectionObserver.instances.at(-1);
  await act(async () => {
    await router.navigate('/offer/one?sort=rating&q=different');
  });
  expect(oldObserver?.disconnect).toHaveBeenCalled();
  act(() => oldObserver?.intersect());
  expect(document.title).toBe('Other page');
  await act(async () => {
    await router.navigate(-1);
  });
  expect(screen.getByRole('searchbox')).toBe(search);
  expect(search).toHaveValue('unfinished draft');
  expect(screen.getAllByRole('article')).toHaveLength(PAGE_SIZE * 3);
  expect(screen.getAllByRole('article')[0]).toBe(card);
  expect(window.scrollY).toBe(640);
  act(() => MockIntersectionObserver.instances.at(-1)?.intersect());
  expect(screen.getAllByRole('article')).toHaveLength(PAGE_SIZE * 3);
  fireEvent.wheel(window);
  act(() => MockIntersectionObserver.instances.at(-1)?.intersect());
  expect(screen.getAllByRole('article')).toHaveLength(PAGE_SIZE * 4);
});

it('leaves only the visible title when retained main has a catalog error', async () => {
  const {router, store} = mount();
  act(() => {
    store.dispatch(fetchOffers.pending('error-request', undefined));
    store.dispatch(fetchOffers.rejected(new Error('offline'), 'error-request', undefined));
  });
  await act(async () => {
    await router.navigate('/login');
  });
  await waitFor(() => {
    expect(document.querySelectorAll('title')).toHaveLength(1);
  });
  expect(document.title).toBe('Other page');
});

it.each(['/offer/direct', '/login', '/favorites', '/missing'])('does not premount main on direct entry %s', async (entry) => {
  const {router} = mount(entry);
  expect(screen.queryByTestId('map')).not.toBeInTheDocument();
  expect(document.querySelector('.cities')).not.toBeInTheDocument();
  expect(MockIntersectionObserver.instances).toHaveLength(0);
  await act(async () => {
    await router.navigate('/');
  });
  const search = screen.getByRole('searchbox');
  for (const target of ['/login', '/favorites', '/missing', '/offer/next']) {
    await act(async () => {
      await router.navigate(target);
    });
    expect(document.querySelectorAll('.cities')).toHaveLength(1);
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', {name: 'Other page'})).toBeVisible();
    await act(async () => {
      await router.navigate(-1);
    });
    expect(screen.getByRole('searchbox')).toBe(search);
  }
});

it('retains the last main query while hidden and accepts live URL contexts on reveal', async () => {
  const {router} = mount('/?sort=price-asc&q=Flat');
  const search = screen.getByRole('searchbox');
  act(() => MockIntersectionObserver.instances.at(-1)?.intersect());
  expect(screen.getAllByRole('article')).toHaveLength(PAGE_SIZE * 2);
  await act(async () => {
    await router.navigate('/offer/one?q=unrelated&sort=top-rated#details');
  });
  expect(search).toHaveValue('Flat');
  expect(document.querySelector('.sort__current')).toHaveTextContent('Price: low to high');
  await act(async () => {
    await router.navigate('/?sort=top-rated&q=Flat%201');
  });
  expect(screen.getByRole('searchbox')).toHaveValue('Flat 1');
  expect(screen.getAllByRole('article')).toHaveLength(PAGE_SIZE);
  expect(screen.getByRole('button', {name: /Top rated/})).toBeInTheDocument();
  await act(async () => {
    await router.navigate('/?sort=price-desc&q=Flat');
  });
  expect(screen.getAllByRole('article')).toHaveLength(PAGE_SIZE);
  expect(screen.getByRole('searchbox')).toHaveValue('Flat');
  expect(screen.getByRole('button', {name: /high to low/})).toBeInTheDocument();
});

it('reveals current Redux offer data and resets incompatible list identity', async () => {
  const {router, store} = mount();
  act(() => MockIntersectionObserver.instances.at(-1)?.intersect());
  await act(async () => {
    await router.navigate('/offer/one');
  });
  act(() => {
    store.dispatch(fillOffers(store.getState().offers.offers.slice(0, 6).map((offer) => ({...offer, title: `Updated ${offer.title}`}))));
  });
  await act(async () => {
    await router.navigate(-1);
  });
  expect(screen.getAllByRole('article')).toHaveLength(PAGE_SIZE);
  expect(screen.getByRole('link', {name: 'Updated Flat 0'})).toBeInTheDocument();
  expect(window.scrollY).toBe(0);
});


it('keeps portions for refreshed offer fields and follows the current Redux city on reveal', async () => {
  const {router, store} = mount();
  act(() => MockIntersectionObserver.instances.at(-1)?.intersect());
  await act(async () => {
    await router.navigate('/offer/one');
  });
  act(() => {
    store.dispatch(fillOffers(store.getState().offers.offers.map((offer) => ({...offer, title: `Fresh ${offer.title}`}))));
  });
  await act(async () => {
    await router.navigate(-1);
  });
  expect(screen.getAllByRole('article')).toHaveLength(PAGE_SIZE * 2);
  expect(screen.getByRole('link', {name: 'Fresh Flat 0'})).toBeInTheDocument();
  await act(async () => {
    await router.navigate('/favorites');
  });
  act(() => {
    store.dispatch(changeCity('Amsterdam'));
  });
  await act(async () => {
    await router.navigate(-1);
  });
  await waitFor(() => {
    expect(document.title).toBe('Six Cities - Amsterdam');
  });
  expect(screen.queryByRole('article')).not.toBeInTheDocument();
  expect(screen.getByRole('link', {name: 'Amsterdam'})).toHaveAttribute('aria-current', 'page');
});


it('removes main city and card transition names while hidden and restores them on reveal', async () => {
  const {router} = mount();
  const names = [transitionName('city', 'content', 'main'), transitionName('offer', 'offer-0', 'main')];
  const namedElements = names.map((name) => {
    const element = document.querySelector(`[data-transition-name="${name}"]`);
    expect(element).toBeInTheDocument();
    return element;
  });
  await act(async () => {
    await router.navigate('/offer/one');
  });
  await waitFor(() => {
    namedElements.forEach((element) => {
      expect(element).toHaveAttribute('data-transition-name', 'none');
    });
  });
  await act(async () => {
    await router.navigate(-1);
  });
  namedElements.forEach((element, index) => {
    expect(element).toHaveAttribute('data-transition-name', names[index]);
  });
});


it('discards retained portions when the saved reveal snapshot has incompatible ordered ids', async () => {
  const {router, store} = mount();
  act(() => MockIntersectionObserver.instances.at(-1)?.intersect());
  act(() => MockIntersectionObserver.instances.at(-1)?.intersect());
  expect(screen.getAllByRole('article')).toHaveLength(PAGE_SIZE * 3);
  const key = router.state.location.key;
  await act(async () => {
    await router.navigate('/login');
  });
  const snapshot = store.getState().city.catalogSnapshots[key];
  expect(snapshot).toBeDefined();
  if (!snapshot) {
    throw new Error('Departure must capture a catalog snapshot');
  }
  act(() => {
    store.dispatch(saveCatalogSnapshot({key, snapshot: {...snapshot, ids: [...snapshot.ids].reverse(), scrollY: 900}}));
  });
  await act(async () => {
    await router.navigate(-1);
  });
  expect(screen.getAllByRole('article')).toHaveLength(PAGE_SIZE);
  expect(window.scrollY).toBe(0);
  expect(store.getState().city.catalogSnapshots[key]).toBeUndefined();
});

it('restores saved portions before scrolling after hidden ids change and return', async () => {
  const {router, store} = mount();
  const original = store.getState().offers.offers;
  act(() => MockIntersectionObserver.instances.at(-1)?.intersect());
  act(() => MockIntersectionObserver.instances.at(-1)?.intersect());
  vi.stubGlobal('scrollY', 640);
  await act(async () => {
    await router.navigate('/offer/one');
  });
  await act(async () => {
    store.dispatch(fillOffers([...original].reverse()));
    await router.navigate('/login');
  });
  await waitFor(() => {
    expect(document.querySelector('article h3')).toHaveTextContent(`Flat ${String(PAGE_SIZE * 4 - 1)}`);
  });
  await act(async () => {
    store.dispatch(fillOffers(original));
    await router.navigate('/favorites', {replace: true});
  });
  const restoredCardCounts: number[] = [];
  vi.spyOn(window, 'scrollTo').mockImplementation((_x, y) => {
    if (y === 640) {
      restoredCardCounts.push(document.querySelectorAll('article').length);
    }
  });
  await act(async () => {
    await router.navigate(-2);
  });
  expect(screen.getAllByRole('article')).toHaveLength(PAGE_SIZE * 3);
  expect(restoredCardCounts).toEqual([PAGE_SIZE * 3]);
});

it('applies the retained displayed search draft on Enter after reveal', async () => {
  vi.useFakeTimers({toFake: ['setTimeout', 'clearTimeout']});
  const {router} = mount();
  fireEvent.change(screen.getByRole('searchbox'), {target: {value: 'Flat 1'}});
  await act(async () => {
    await router.navigate('/offer/one');
  });
  await act(async () => {
    await router.navigate(-1);
  });
  const search = screen.getByRole('searchbox');
  expect(search).toHaveValue('Flat 1');
  expect(new URLSearchParams(router.state.location.search).get('q')).toBe('');
  fireEvent.keyDown(search, {key: 'Enter'});
  expect(new URLSearchParams(router.state.location.search).get('q')).toBe('Flat 1');
});

it('retains the phone Map selection across another route and can return to List', async () => {
  installMatchMedia(TestWidth.Phone);
  const {router} = mount();
  fireEvent.click(screen.getByRole('radio', {name: 'Map'}));
  expect(screen.getByRole('radio', {name: 'Map'})).toBeChecked();
  expect(screen.getByTestId('map')).toBeVisible();
  expect(screen.queryByRole('article')).not.toBeInTheDocument();
  await act(async () => {
    await router.navigate('/offer/one');
  });
  await act(async () => {
    await router.navigate(-1);
  });
  expect(screen.getByRole('radio', {name: 'Map'})).toBeChecked();
  expect(screen.getByTestId('map')).toBeVisible();
  expect(screen.queryByRole('article')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('radio', {name: 'List'}));
  expect(screen.getByRole('radio', {name: 'List'})).toBeChecked();
  expect(screen.queryByTestId('map')).not.toBeInTheDocument();
  expect(screen.getAllByRole('article')).toHaveLength(PAGE_SIZE);
});

it('keeps the URL key and portions when Enter reapplies the already applied query', () => {
  const {router} = mount('/?q=Flat');
  act(() => MockIntersectionObserver.instances.at(-1)?.intersect());
  act(() => MockIntersectionObserver.instances.at(-1)?.intersect());
  expect(screen.getAllByRole('article')).toHaveLength(PAGE_SIZE * 3);
  const key = router.state.location.key;
  fireEvent.keyDown(screen.getByRole('searchbox'), {key: 'Enter'});
  expect(router.state.location.key).toBe(key);
  expect(screen.getAllByRole('article')).toHaveLength(PAGE_SIZE * 3);
});

it('resumes a pending search after leaving and revealing main', async () => {
  vi.useFakeTimers({toFake: ['setTimeout', 'clearTimeout']});
  const {router} = mount();
  fireEvent.change(screen.getByRole('searchbox'), {target: {value: 'Flat 1'}});
  await act(async () => {
    await router.navigate('/offer/one');
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(DEBOUNCE_DELAY_MS * 2);
  });
  await act(async () => {
    await router.navigate(-1);
  });
  expect(screen.getByRole('searchbox')).toHaveValue('Flat 1');
  await act(async () => {
    await vi.advanceTimersByTimeAsync(DEBOUNCE_DELAY_MS);
  });
  expect(new URLSearchParams(router.state.location.search).get('q')).toBe('Flat 1');
  expect(screen.getByRole('link', {name: 'Flat 1'})).toBeInTheDocument();
  expect(screen.queryByRole('link', {name: 'Flat 0'})).not.toBeInTheDocument();
});
