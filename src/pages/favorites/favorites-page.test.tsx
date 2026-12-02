import {Profiler} from 'react';
import {fetchFavorites} from '../../store/favorites/thunks';
import MockAdapter from 'axios-mock-adapter';
import {screen, within, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it} from 'vitest';
import {createStore} from '../../store/store';
import {createAPI} from '../../services/api';
import {fillOffers} from '../../store/offers/offers';
import {login} from '../../store/user/thunks';
import {renderWithRouter} from '../../mocks/render-with-router';
import {offers} from '../../mocks/offers';
import {authInfo} from '../../mocks/user';
import FavoritesPage from './favorites-page';

const favoriteOffers = offers.filter((offer) => offer.isFavorite);
function setup() {
  const api = createAPI();
  const mock = new MockAdapter(api);
  const store = createStore(api);
  store.dispatch(login.pending('auth', {email: '', password: ''}));
  store.dispatch(login.fulfilled(authInfo, 'auth', {email: '', password: ''}));
  store.dispatch(fillOffers(offers));
  mock.onGet('/favorite').reply(200, favoriteOffers);
  return {store, mock};
}
describe('FavoritesPage', () => {
  it('never commits cached cards on the first render of a new mount', async () => {
    const {store, mock} = setup();
    await store.dispatch(fetchFavorites());
    let finish: (response: [number, object[]]) => void = () => {
      throw new Error('GET did not start');
    };
    mock.onGet('/favorite').reply(() => new Promise((resolve) => {
      finish = resolve;
    }));
    const commits: {cards: number; loading: boolean}[] = [];
    const view = renderWithRouter(
      <Profiler
        id="favorites" onRender={() => {
          commits.push({cards: screen.queryAllByRole('article').length, loading: screen.queryByRole('status') !== null});
        }}
      >
        <FavoritesPage />
      </Profiler>, {store});
    expect(commits[0]).toEqual({cards: 0, loading: true});
    expect(mock.history.get).toHaveLength(2);
    finish([200, []]);
    await screen.findByRole('heading', {name: 'Nothing yet saved'});
    expect(screen.getByRole('heading', {level: 1, name: 'Favorites (empty)'})).toHaveClass('visually-hidden');
    expect(screen.getByRole('region', {name: 'Nothing yet saved'})).toHaveClass('favorites__empty');
    expect(document.querySelector('.empty__image')).toHaveAttribute('src', '/img/nothing-saved.svg');
    expect(screen.getByRole('link', {name: 'Find a place'})).toHaveAttribute('href', '/');
    expect(document.querySelector('.favorites')).toHaveClass('favorites--empty');
    view.unmount();
  });
  it('uses the same Redux favorite count in the tab title and header', async () => {
    const {store, mock} = setup();
    mock.onGet('/favorite').reply(200, [{...offers[0], isFavorite: true}]);
    store.dispatch(fillOffers([{...offers[0], isFavorite: true}]));
    renderWithRouter(<FavoritesPage />, {store});
    await screen.findByRole('heading', {name: 'Saved listing'});
    expect(document.title).toBe('Six Cities - Favorites (1)');
    expect(screen.getByLabelText('В избранном: 1')).toBeInTheDocument();
  });
  it('shows only server favorite offers as row cards and groups them under cities', async () => {
    const {store, mock} = setup();
    renderWithRouter(<FavoritesPage />, {store});
    const cards = await screen.findAllByRole('article');
    expect(cards).toHaveLength(favoriteOffers.length);
    cards.forEach((card) => expect(card).toHaveClass('place-card--row'));
    offers.filter((offer) => !offer.isFavorite).forEach((offer) => {
      expect(screen.queryByRole('link', {name: offer.title})).not.toBeInTheDocument();
    });
    const cityName = favoriteOffers[0].city.name;
    const section = screen.getByRole('region', {name: cityName});
    expect(within(section).getByRole('link', {name: cityName})).toHaveAttribute('href', '/');
    expect(within(section).getAllByRole('article')).toHaveLength(favoriteOffers.filter((offer) => offer.city.name === cityName).length);
    expect(document.title).toBe(`Six Cities - Favorites (${String(favoriteOffers.length)})`);
    expect(screen.getByLabelText(`В избранном: ${String(favoriteOffers.length)}`)).toBeInTheDocument();
    expect(mock.history.get).toHaveLength(1);
  });
  it('shows loader, retries GET failure, and displays the minimal empty state', async () => {
    const {store, mock} = setup();
    mock.onGet('/favorite').reply(500);
    renderWithRouter(<FavoritesPage />, {store});
    expect(screen.getByRole('status')).toBeInTheDocument();
    await screen.findByRole('alert');
    mock.onGet('/favorite').reply(200, []);
    await userEvent.click(screen.getByRole('button', {name: 'Try again'}));
    await screen.findByRole('heading', {name: 'Nothing yet saved'});
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
    expect(mock.history.get).toHaveLength(2);
  });
  it('gets fresh server data each mount without showing cached cards and aborts on departure', async () => {
    const {store, mock} = setup();
    const first = renderWithRouter(<FavoritesPage />, {store});
    await screen.findAllByRole('article');
    first.unmount();
    let finish: (response: [number, object[]]) => void = () => {
      throw new Error('GET did not start');
    };
    mock.onGet('/favorite').reply(() => new Promise((resolve) => {
      finish = resolve;
    }));
    const second = renderWithRouter(<FavoritesPage />, {store});
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
    expect(mock.history.get).toHaveLength(2);
    second.unmount();
    finish([200, []]);
    await waitFor(() => {
      expect(store.getState().favorites.status).toBe('idle');
    });
    expect(store.getState().notifications).toEqual([]);
  });
});
