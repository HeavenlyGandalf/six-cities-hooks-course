import {RECENT_COUNT} from '../../course-parameters';
import {act, fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import {createMemoryRouter} from 'react-router';
import {describe, expect, it, vi} from 'vitest';
import App from './app';
import {createAppRoutes} from './router';
import {createAPI} from '../../services/api';
import {createStore} from '../../store/store';
import {fillOffers} from '../../store/offers/offers';
import {checkAuth} from '../../store/user/thunks';
import {authInfo} from '../../mocks/user';
import {sessionEnded} from '../../store/user/session';
import {mockOfferApi} from '../../mocks/mock-offer-api';
import {offers} from '../../mocks/offers';
import {fullOffers} from '../../mocks/offer';
import {RECENTLY_VIEWED_KEY} from '../../hooks/use-recently-viewed/use-recently-viewed';
import {setWidth, TestWidth} from '../../mocks/match-media';
import {APIRoute, RETRY_DELAY_MS, UiText} from '../../const';

vi.mock('../map/map', () => ({default: () => <div data-testid="map" />}));

function mount(entry = '/') {
  const api = createAPI();
  const mock = mockOfferApi(api);
  const store = createStore(api);
  store.dispatch(sessionEnded());
  store.dispatch(fillOffers(offers));
  const router = createMemoryRouter(createAppRoutes(store), {initialEntries: [entry]});
  const view = render(<App router={router} store={store} />);
  return {store, router, mock, ...view};
}

async function navigate(router: ReturnType<typeof createMemoryRouter>, path: string | number) {
  await act(async () => {
    if (typeof path === 'number') {
      await router.navigate(path);
    } else {
      await router.navigate(path);
    }
  });
}

function recentTitles() {
  return within(screen.getByRole('region', {name: 'Recently viewed'})).getAllByRole('article').map((article) => within(article).getByRole('heading')).map((heading) => heading.textContent);
}

describe('recently viewed through the real App', () => {
  it('places the pagination sentinel after recent cards while more catalog pages remain', () => {
    localStorage.setItem(RECENTLY_VIEWED_KEY, JSON.stringify([offers[0].id]));
    const app = mount();
    const catalog = Array.from({length: 8}, (_, index) => ({...offers[0], id: index === 0 ? offers[0].id : `extra-${String(index)}`}));
    act(() => {
      app.store.dispatch(fillOffers(catalog));
    });
    const recent = screen.getByRole('region', {name: 'Recently viewed'});
    const sentinel = document.querySelector('.catalog-sentinel');
    expect(sentinel).toBeInTheDocument();
    expect(recent.nextElementSibling).toBe(sentinel);
  });

  it('records successful visits across Activity Back, bounds/reorders history and restores after reload', async () => {
    const app = mount();
    const search = screen.getByRole('searchbox');
    expect(screen.queryByRole('region', {name: 'Recently viewed'})).not.toBeInTheDocument();
    const visits = fullOffers.slice(0, RECENT_COUNT + 1);
    for (const offer of visits) {
      await navigate(app.router, `/offer/${offer.id}`);
      await screen.findByRole('heading', {level: 1, name: offer.title});
      await navigate(app.router, -1);
      await waitFor(() => {
        expect(screen.getByRole('searchbox')).toBe(search);
      });
    }
    const latestVisits = visits.slice(-RECENT_COUNT).reverse();
    expect(app.store.getState().recentlyViewed.ids).toEqual(latestVisits.map((offer) => offer.id));
    await screen.findByRole('region', {name: 'Recently viewed'});
    const recent = screen.getByRole('region', {name: 'Recently viewed'});
    expect(within(recent).getAllByRole('article').map((article) => within(article).getByRole('heading').textContent)).toEqual(latestVisits.map((offer) => offer.title));
    await navigate(app.router, `/offer/${visits[1].id}`);
    await screen.findByRole('heading', {level: 1, name: visits[1].title});
    await navigate(app.router, -1);
    await screen.findByRole('searchbox');
    const expected = [visits[1], ...latestVisits.filter((offer) => offer.id !== visits[1].id)].map((offer) => offer.id);
    expect(app.store.getState().recentlyViewed.ids).toEqual(expected);
    app.unmount();
    const reload = mount();
    expect(reload.store.getState().recentlyViewed.ids).toEqual(expected);
    expect(within(screen.getByRole('region', {name: 'Recently viewed'})).getAllByRole('article')).toHaveLength(RECENT_COUNT);
  });

  it('toggles a recent card bookmark through the API and updates both catalog and recent cards', async () => {
    const offer = offers[0];
    localStorage.setItem(RECENTLY_VIEWED_KEY, JSON.stringify([offer.id]));
    const app = mount();
    const {token: _token, ...profile} = authInfo;
    act(() => {
      app.store.dispatch(checkAuth.pending('recent-auth', undefined));
      app.store.dispatch(checkAuth.fulfilled(profile, 'recent-auth', undefined));
    });
    const path = `${APIRoute.Favorite}/${offer.id}/1`;
    app.mock.onPost(path).reply(200, {...fullOffers[0], isFavorite: true});
    const recent = screen.getByRole('region', {name: UiText.RecentlyViewed});
    const button = within(recent).getByRole('button', {name: UiText.AddToFavorites});
    expect(button).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(button);
    await waitFor(() => {
      expect(button).toHaveAttribute('aria-pressed', 'true');
      expect(button).toHaveAttribute('aria-busy', 'false');
    });
    expect(app.mock.history.post.map((request) => request.url)).toEqual([path]);
    expect(app.store.getState().offers.offers.find((item) => item.id === offer.id)?.isFavorite).toBe(true);
    const mainCard = document.querySelector('.places-layout__list > .places-grid > article');
    expect(mainCard?.querySelector('button')).toHaveAttribute('aria-pressed', 'true');
  });

  it('ignores loading, 404 and failed offers, then records only a successful retry', async () => {
    const app = mount();
    await navigate(app.router, '/offer/unknown');
    await screen.findByRole('heading', {name: '404 Not Found'});
    expect(app.store.getState().recentlyViewed.ids).toEqual([]);
    const offer = fullOffers[0];
    app.mock.resetHandlers();
    app.mock.onGet(`${APIRoute.Offers}/${offer.id}`).reply(500);
    app.mock.onGet(new RegExp(`${APIRoute.Nearby}$`)).reply(200, []);
    app.mock.onGet(new RegExp(`^${APIRoute.Comments}/`)).reply(200, []);
    await navigate(app.router, `/offer/${offer.id}`);
    expect(app.store.getState().recentlyViewed.ids).toEqual([]);
    await screen.findByRole('heading', {name: UiText.ServerErrorTitle}, {timeout: RETRY_DELAY_MS * 3});
    expect(app.store.getState().recentlyViewed.ids).toEqual([]);
    app.mock.onGet(`${APIRoute.Offers}/${offer.id}`).reply(200, offer);
    fireEvent.click(screen.getByRole('button', {name: /try again/i}));
    await screen.findByRole('heading', {level: 1, name: offer.title});
    expect(app.store.getState().recentlyViewed.ids).toEqual([offer.id]);
  });

  it('keeps history independent of filters and fresh catalog data, and hides it in mobile map mode', async () => {
    const offer = offers[0];
    localStorage.setItem(RECENTLY_VIEWED_KEY, JSON.stringify([offer.id]));
    const app = mount('/?q=no-such-offer');
    expect(screen.getByRole('region', {name: 'Recently viewed'})).toBeInTheDocument();
    expect(recentTitles()).toContain(offer.title);
    const updatedOffers = offers.map((item) => item.id === offer.id ? {...item, title: 'Fresh title', price: 987, isFavorite: true} : item);
    act(() => {
      app.store.dispatch(fillOffers(updatedOffers));
    });
    const recent = screen.getByRole('region', {name: 'Recently viewed'});
    expect(within(recent).getByText('Fresh title')).toBeInTheDocument();
    expect(within(recent).getByText('€987')).toBeInTheDocument();
    expect(within(recent).getByRole('button', {name: UiText.RemoveFromFavorites})).toHaveAttribute('aria-pressed', 'true');
    await navigate(app.router, '/');
    act(() => {
      setWidth(TestWidth.Phone);
    });
    fireEvent.click(screen.getByLabelText('Map'));
    expect(screen.queryByRole('region', {name: 'Recently viewed'})).not.toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('List'));
    expect(screen.getByRole('region', {name: 'Recently viewed'})).toBeInTheDocument();
    await navigate(app.router, '/login');
    act(() => {
      localStorage.setItem(RECENTLY_VIEWED_KEY, JSON.stringify([offers[1].id]));
      window.dispatchEvent(new StorageEvent('storage', {key: RECENTLY_VIEWED_KEY, newValue: JSON.stringify([offers[1].id]), storageArea: localStorage}));
    });
    expect(app.store.getState().recentlyViewed.ids).toEqual([offers[1].id]);
    await navigate(app.router, -1);
    await waitFor(() => {
      expect(within(screen.getByRole('region', {name: 'Recently viewed'})).getByText(offers[1].title)).toBeInTheDocument();
    });
  });
});
