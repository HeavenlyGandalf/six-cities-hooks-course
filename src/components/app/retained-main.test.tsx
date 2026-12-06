import {act, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {Provider} from 'react-redux';
import {createMemoryRouter, RouterProvider} from 'react-router';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import {NavigationRouterContext} from '../../contexts/navigation-router-context';
import {createStore} from '../../store/store';
import {fillOffers} from '../../store/offers/offers';
import {fetchOffers} from '../../store/offers/api-actions';
import {sessionEnded} from '../../store/user/session';
import {offers} from '../../mocks/offers';
import {installIntersectionObserver, MockIntersectionObserver} from '../../mocks/intersection-observer';
import {installMatchMedia, TestWidth} from '../../mocks/match-media';
import ScrollManager from '../scroll-manager/scroll-manager';
import RetainedMain from './retained-main';

vi.mock('../map/map', () => ({default: () => <div data-testid="map" />}));

function mount(entry = '/?sort=price-asc&q=') {
  const store = createStore();
  store.dispatch(sessionEnded());
  store.dispatch(fillOffers(Array.from({length: 16}, (_, index) => ({...offers[0], id: `offer-${String(index)}`, title: `Flat ${String(index)}`, city: {...offers[0].city, name: 'Paris'}}))));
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
afterEach(() => vi.unstubAllGlobals());

it('reveals the same main DOM, draft, three portions and window position', async () => {
  const {router} = mount();
  for (let page = 0; page < 2; page++) {
    act(() => MockIntersectionObserver.instances.at(-1)?.intersect());
  }
  expect(screen.getAllByRole('article')).toHaveLength(12);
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
  expect(screen.getAllByRole('article')).toHaveLength(12);
  expect(screen.getAllByRole('article')[0]).toBe(card);
  expect(window.scrollY).toBe(640);
  act(() => MockIntersectionObserver.instances.at(-1)?.intersect());
  expect(screen.getAllByRole('article')).toHaveLength(12);
  fireEvent.wheel(window);
  act(() => MockIntersectionObserver.instances.at(-1)?.intersect());
  expect(screen.getAllByRole('article')).toHaveLength(16);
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
