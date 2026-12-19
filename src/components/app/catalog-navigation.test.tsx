import {act, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {createMemoryRouter} from 'react-router';
import {createAPI} from '../../services/api';
import {createStore} from '../../store/store';
import {fillOffers} from '../../store/offers/offers';
import {sessionEnded} from '../../store/user/session';
import {changeCity, saveCatalogSnapshot} from '../../store/city/city';
import {fetchOffers} from '../../store/offers/api-actions';
import {fullOffers} from '../../mocks/offer';
import {mockOfferApi} from '../../mocks/mock-offer-api';
import {MockIntersectionObserver} from '../../mocks/intersection-observer';
import {setWidth, TestWidth} from '../../mocks/match-media';
import type {OfferPreview} from '../../types/offer';
import {UiText} from '../../const';
import {PAGE_SIZE} from '../../course-parameters';
import App from './app';
import {createAppRoutes} from './router';

const catalog: OfferPreview[] = Array.from({length: PAGE_SIZE * 4}, (_, index) => ({...fullOffers[0], previewImage: '/img/offers/1.jpg', id: index === 0 ? fullOffers[0].id : `paris-${String(index)}`, title: `Paris flat ${String(index)}`, city: {...fullOffers[0].city, name: 'Paris'}}));
const map = vi.fn<(props: {offers: OfferPreview[]}) => void>();
vi.mock('../map/map', () => ({default: (props: {offers: OfferPreview[]}) => {
  map(props);
  return <div data-testid="map" />;
}}));

function setup(route = '/') {
  const api = createAPI();
  mockOfferApi(api);
  const store = createStore(api);
  store.dispatch(sessionEnded());
  store.dispatch(fillOffers(catalog));
  const router = createMemoryRouter(createAppRoutes(store), {initialEntries: [route]});
  render(<App store={store} router={router} />);
  return {store, router};
}

function nextPage() {
  act(() => {
    MockIntersectionObserver.instances.at(-1)?.intersect();
  });
}

function catalogCards() {
  return screen.getAllByRole('article').filter((card) => card.parentElement?.matches('.places-layout__list > .places-grid'));
}

describe('catalog navigation', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('commits three pages before restoring scroll on a real offer POP without loading a fourth', async () => {
    const {store, router} = setup();
    expect(catalogCards()).toHaveLength(PAGE_SIZE);
    expect(screen.getByRole('heading', {level: 2})).toHaveTextContent(`${String(PAGE_SIZE * 4)} places to stay in Paris`);
    expect(map.mock.lastCall?.[0].offers).toHaveLength(PAGE_SIZE * 4);
    nextPage();
    nextPage();
    expect(catalogCards()).toHaveLength(PAGE_SIZE * 3);
    const entryKey = router.state.location.key;
    vi.spyOn(window, 'scrollY', 'get').mockReturnValue(740);
    const oldObserver = MockIntersectionObserver.instances.at(-1);
    const restoreCounts: number[] = [];
    vi.spyOn(window, 'scrollTo').mockImplementation((_x, y) => {
      if (y === 740) {
        restoreCounts.push(document.querySelectorAll('.places-grid > article').length);
      }
    });
    fireEvent.click(screen.getByRole('link', {name: 'Paris flat 0'}));
    await screen.findByRole('heading', {level: 1, name: fullOffers[0].title});
    expect(store.getState().city.catalogSnapshots[entryKey]?.pageCount).toBe(3);
    expect(store.getState().city.catalogSnapshots[entryKey]?.scrollY).toBe(740);
    await act(async () => {
      await router.navigate(-1);
    });
    await waitFor(() => {
      expect(catalogCards()).toHaveLength(PAGE_SIZE * 3);
    });
    expect(restoreCounts).toEqual([PAGE_SIZE * 3]);
    act(() => {
      oldObserver?.intersect();
    });
    expect(catalogCards()).toHaveLength(PAGE_SIZE * 3);
    expect(document.querySelector('.catalog-sentinel')).not.toBeInTheDocument();
    fireEvent.pointerDown(window);
    nextPage();
    expect(catalogCards()).toHaveLength(PAGE_SIZE * 4);
  });

  it('keeps pages and fresh favorite fields for the same ids, and resets city/sort/query contexts', async () => {
    const {store, router} = setup();
    nextPage();
    const favorites = catalog.map((offer) => ({...offer, isFavorite: true}));
    act(() => {
      store.dispatch(fillOffers(favorites));
    });
    expect(catalogCards()).toHaveLength(PAGE_SIZE * 2);
    expect(screen.getAllByRole('button', {name: UiText.RemoveFromFavorites})).toHaveLength(PAGE_SIZE * 2);
    await act(async () => {
      await router.navigate('/?sort=price-asc');
    });
    expect(catalogCards()).toHaveLength(PAGE_SIZE);
    nextPage();
    await act(async () => {
      await router.navigate('/?sort=price-asc&q=Paris');
    });
    expect(catalogCards()).toHaveLength(PAGE_SIZE);
    nextPage();
    const twoCities = [...catalog, ...catalog.map((offer) => ({...offer, city: {...offer.city, name: 'Amsterdam'}}))];
    act(() => {
      store.dispatch(fillOffers(twoCities));
    });
    const scroll = vi.spyOn(window, 'scrollTo');
    scroll.mockClear();
    act(() => {
      store.dispatch(changeCity('Amsterdam'));
    });
    expect(catalogCards()).toHaveLength(PAGE_SIZE);
    expect(scroll).toHaveBeenCalledWith(0, 0);
  });

  it('waits for loaded data, discards incompatible snapshots and handles empty lists', async () => {
    const {store, router} = setup();
    await act(async () => {
      await router.navigate('/login');
    });
    const key = Object.keys(store.getState().city.catalogSnapshots)[0];
    store.dispatch(saveCatalogSnapshot({key, snapshot: {listKey: 'wrong', ids: ['wrong'], pageCount: 3, scrollY: 900}}));
    act(() => {
      store.dispatch(fetchOffers.pending('reload', undefined));
    });
    const scroll = vi.spyOn(window, 'scrollTo');
    scroll.mockClear();
    await act(async () => {
      await router.navigate(-1);
    });
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
    await screen.findByRole('status');
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
    expect(scroll).not.toHaveBeenCalled();
    act(() => {
      store.dispatch(fillOffers(catalog));
    });
    expect(catalogCards()).toHaveLength(PAGE_SIZE);
    expect(scroll).toHaveBeenCalledWith(0, 0);
    expect(store.getState().city.catalogSnapshots[key]).toBeUndefined();
    act(() => {
      store.dispatch(fillOffers([]));
    });
    expect(screen.getByRole('heading', {name: UiText.NoPlaces})).toBeInTheDocument();
    expect(document.querySelector('.catalog-sentinel')).not.toBeInTheDocument();
  });

  it('disconnects observers in phone Map mode and preserves other route POP positions', async () => {
    const {router} = setup();
    const observer = MockIntersectionObserver.instances.at(-1);
    act(() => {
      setWidth(TestWidth.Phone);
    });
    fireEvent.click(screen.getByRole('radio', {name: UiText.ViewMap}));
    expect(observer?.disconnect).toHaveBeenCalled();
    expect(document.querySelector('.catalog-sentinel')).not.toBeInTheDocument();
    await act(async () => {
      await router.navigate('/login');
    });
    vi.spyOn(window, 'scrollY', 'get').mockReturnValue(130);
    await act(async () => {
      await router.navigate('/missing');
    });
    const scroll = vi.spyOn(window, 'scrollTo');
    scroll.mockClear();
    await act(async () => {
      await router.navigate(-1);
    });
    await waitFor(() => {
      expect(scroll).toHaveBeenCalledWith(0, 130);
    });
    expect(window.history.scrollRestoration).toBe('manual');
  });

  it('resumes paging on actual scroll movement after POP, ignoring the restoration scroll event', async () => {
    const {router} = setup();
    nextPage();
    nextPage();
    const scrollY = vi.spyOn(window, 'scrollY', 'get').mockReturnValue(740);
    await act(async () => {
      await router.navigate('/login');
      await router.navigate(-1);
    });
    await waitFor(() => {
      expect(catalogCards()).toHaveLength(PAGE_SIZE * 3);
    });
    fireEvent.scroll(window);
    expect(document.querySelector('.catalog-sentinel')).not.toBeInTheDocument();
    scrollY.mockReturnValue(741);
    fireEvent.scroll(window);
    expect(document.querySelector('.catalog-sentinel')).toBeInTheDocument();
    nextPage();
    expect(catalogCards()).toHaveLength(PAGE_SIZE * 4);
  });

  it.each([
    ['/login', '/login#login%2Demail', 'login-email'],
    ['/?q=missing', '/?q=missing#places-empty-title', 'places-empty-title'],
  ])('restores an existing hash target after commit from %s', async (initial, destination, targetId) => {
    const {router} = setup(initial);
    const target = document.getElementById(targetId);
    expect(target).not.toBeNull();
    const scrollIntoView = vi.fn();
    if (target) {
      target.scrollIntoView = scrollIntoView;
    }
    const scroll = vi.spyOn(window, 'scrollTo');
    scroll.mockClear();
    await act(async () => {
      await router.navigate(destination);
    });
    expect(scrollIntoView).toHaveBeenCalledOnce();
    expect(scroll).not.toHaveBeenCalled();
    await act(async () => {
      await router.navigate(`${initial}#missing-target`);
    });
    expect(scroll).toHaveBeenCalledWith(0, 0);
  });

  it('rejects a snapshot with a matching list context but reordered ids', async () => {
    const {store, router} = setup();
    nextPage();
    nextPage();
    const key = router.state.location.key;
    await act(async () => {
      await router.navigate('/login');
    });
    const saved = store.getState().city.catalogSnapshots[key];
    expect(saved).toBeDefined();
    if (saved) {
      store.dispatch(saveCatalogSnapshot({key, snapshot: {...saved, ids: [...saved.ids].reverse(), scrollY: 900}}));
    }
    const scroll = vi.spyOn(window, 'scrollTo');
    scroll.mockClear();
    await act(async () => {
      await router.navigate(-1);
    });
    await waitFor(() => {
      expect(catalogCards()).toHaveLength(PAGE_SIZE);
    });
    expect(scroll).toHaveBeenCalledWith(0, 0);
    expect(scroll).not.toHaveBeenCalledWith(0, 900);
    expect(store.getState().city.catalogSnapshots[key]).toBeUndefined();
  });

  it.each([
    ['/login', '/login#login-email'],
    ['/?q=missing', '/?q=missing#places-empty-title'],
  ])('prefers the saved POP coordinate to the fragment on %s', async (initial, destination) => {
    const {router} = setup(initial);
    const getElementById = document.getElementById.bind(document);
    const scrollIntoView = vi.fn();
    vi.spyOn(document, 'getElementById').mockImplementation((id) => {
      const target = getElementById(id);
      if (target) {
        target.scrollIntoView = scrollIntoView;
      }
      return target;
    });
    await act(async () => {
      await router.navigate(destination);
    });
    expect(scrollIntoView).toHaveBeenCalledOnce();
    vi.spyOn(window, 'scrollY', 'get').mockReturnValue(620);
    await act(async () => {
      await router.navigate('/missing');
    });
    const scroll = vi.spyOn(window, 'scrollTo');
    scroll.mockClear();
    scrollIntoView.mockClear();
    await act(async () => {
      await router.navigate(-1);
    });
    await waitFor(() => {
      expect(scroll).toHaveBeenCalledWith(0, 620);
    });
    expect(scrollIntoView).not.toHaveBeenCalled();
    await act(async () => {
      await router.navigate(`${initial}#%E0%A4%A`);
    });
    expect(scroll).toHaveBeenLastCalledWith(0, 0);
  });

  it('preserves the outgoing snapshot when the catalog was entered through a PUSH query update', async () => {
    const {store, router} = setup();
    await act(async () => {
      await router.navigate('/?q=Paris&sort=price-asc');
    });
    nextPage();
    nextPage();
    const key = router.state.location.key;
    vi.spyOn(window, 'scrollY', 'get').mockReturnValue(620);
    const scroll = vi.spyOn(window, 'scrollTo');
    fireEvent.click(screen.getByRole('link', {name: 'Paris flat 0'}));
    await screen.findByRole('heading', {level: 1, name: fullOffers[0].title});
    expect(store.getState().city.catalogSnapshots[key]?.pageCount).toBe(3);
    await act(async () => {
      await router.navigate(-1);
    });
    await waitFor(() => {
      expect(catalogCards()).toHaveLength(PAGE_SIZE * 3);
    });
    expect(scroll).toHaveBeenCalledWith(0, 620);
    expect(router.state.location.search).toBe('?q=Paris&sort=price-asc');
  });

  it('keeps three pages across phone List Map List while unmounting the list DOM and observer', () => {
    setup();
    act(() => {
      setWidth(TestWidth.Phone);
    });
    nextPage();
    nextPage();
    expect(catalogCards()).toHaveLength(PAGE_SIZE * 3);
    const observer = MockIntersectionObserver.instances.at(-1);
    const scroll = vi.spyOn(window, 'scrollTo');
    scroll.mockClear();
    fireEvent.click(screen.getByRole('radio', {name: UiText.ViewMap}));
    expect(document.querySelector('.places-layout__list')).not.toBeInTheDocument();
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
    expect(document.querySelector('.catalog-sentinel')).not.toBeInTheDocument();
    expect(observer?.disconnect).toHaveBeenCalled();
    act(() => {
      observer?.intersect();
    });
    fireEvent.click(screen.getByRole('radio', {name: UiText.ViewList}));
    expect(catalogCards()).toHaveLength(PAGE_SIZE * 3);
    expect(scroll).not.toHaveBeenCalled();
  });
});
