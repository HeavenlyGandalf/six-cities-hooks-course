import {createStore} from '../../store/store';
import {fillOffers} from '../../store/offers/offers';
import {login} from '../../store/user/thunks';
import {screen, within} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';
import {renderWithRouter} from '../../mocks/render-with-router';
import {offers} from '../../mocks/offers';
import FavoritesPage from './favorites-page';

// Избранное открывается только вошедшему (private-route), поэтому страница проверяется с пользователем.
const {signedInUser} = vi.hoisted(() => ({
  signedInUser: {
    name: 'Oliver',
    avatarUrl: '/img/avatars/user-3.svg',
    isPro: false,
    email: 'oliver@example.com',
    token: 'token',
  },
}));

vi.mock('../../mocks/user', () => ({stubUser: signedInUser}));

const favoriteOffers = offers.filter((offer) => offer.isFavorite);

describe('FavoritesPage', () => {
  it('uses the same Redux favorite count in the tab title and header', () => {
    const store = createStore();
    store.dispatch(fillOffers([{...offers[0], isFavorite: true}]));
    store.dispatch(login.pending('test', {email: '', password: ''}));
    store.dispatch(login.fulfilled(signedInUser, 'test', {email: '', password: ''}));
    renderWithRouter(<FavoritesPage />, {store});
    expect(document.title).toBe('Six Cities - Favorites (1)');
    expect(screen.getByLabelText('В избранном: 1')).toBeInTheDocument();
  });
  it('shows the favorites count in the tab title', () => {
    const store = createStore();
    store.dispatch(fillOffers(offers));
    store.dispatch(login.pending('test', {email: '', password: ''}));
    store.dispatch(login.fulfilled(signedInUser, 'test', {email: '', password: ''}));
    renderWithRouter(<FavoritesPage />, {store});

    expect(document.title).toBe(`Six Cities - Favorites (${String(favoriteOffers.length)})`);
  });

  it('shows only favorite offers as row cards', () => {
    const store = createStore();
    store.dispatch(fillOffers(offers));
    store.dispatch(login.pending('test', {email: '', password: ''}));
    store.dispatch(login.fulfilled(signedInUser, 'test', {email: '', password: ''}));
    renderWithRouter(<FavoritesPage />, {store});

    const cards = screen.getAllByRole('article');
    expect(cards).toHaveLength(favoriteOffers.length);
    cards.forEach((card) => expect(card).toHaveClass('place-card--row'));
    offers
      .filter((offer) => !offer.isFavorite)
      .forEach((offer) => expect(screen.queryByRole('link', {name: offer.title})).not.toBeInTheDocument());
  });

  it('groups offers under a city heading linking to the main page', () => {
    const store = createStore();
    store.dispatch(fillOffers(offers));
    store.dispatch(login.pending('test', {email: '', password: ''}));
    store.dispatch(login.fulfilled(signedInUser, 'test', {email: '', password: ''}));
    renderWithRouter(<FavoritesPage />, {store});

    const cityName = favoriteOffers[0].city.name;
    const section = screen.getByRole('region', {name: cityName});
    expect(within(section).getByRole('link', {name: cityName})).toHaveAttribute('href', '/');
    expect(within(section).getAllByRole('article')).toHaveLength(
      favoriteOffers.filter((offer) => offer.city.name === cityName).length,
    );
  });

  it('shows the favorites count in the header', () => {
    const store = createStore();
    store.dispatch(fillOffers(offers));
    store.dispatch(login.pending('test', {email: '', password: ''}));
    store.dispatch(login.fulfilled(signedInUser, 'test', {email: '', password: ''}));
    renderWithRouter(<FavoritesPage />, {store});

    expect(screen.getByLabelText(`В избранном: ${String(favoriteOffers.length)}`)).toBeInTheDocument();
  });
});
