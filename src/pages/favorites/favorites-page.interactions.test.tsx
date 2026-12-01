import MockAdapter from 'axios-mock-adapter';
import {screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it} from 'vitest';
import {createAPI} from '../../services/api';
import {createStore} from '../../store/store';
import {fillOffers} from '../../store/offers/offers';
import {login} from '../../store/user/thunks';
import {authInfo} from '../../mocks/user';
import {offers} from '../../mocks/offers';
import {CITY_CENTERS} from '../../mocks/cities';
import {renderWithRouter} from '../../mocks/render-with-router';
import FavoritesPage from './favorites-page';

const rows = offers.map((offer, index) => ({...offer, isFavorite: true, city: index === offers.length - 1 ? CITY_CENTERS.Amsterdam : CITY_CENTERS.Paris}));
describe('FavoritesPage server removal interactions', () => {
  it.each(['middle', 'last'] as const)('removes the %s row with a keyboard, preserves focus and restores city, position, count and title on failure', async (position) => {
    const items = position === 'middle' ? rows : [rows[rows.length - 1]];
    const target = position === 'middle' ? items[1] : items[0];
    const api = createAPI();
    const mock = new MockAdapter(api);
    const store = createStore(api);
    store.dispatch(login.pending('auth', {email: '', password: ''}));
    store.dispatch(login.fulfilled(authInfo, 'auth', {email: '', password: ''}));
    store.dispatch(fillOffers(items));
    mock.onGet('/favorite').reply(200, items);
    let finish: (response: [number, object]) => void = () => {
      throw new Error('POST did not start');
    };
    mock.onPost(`/favorite/${target.id}/0`).reply(() => new Promise((resolve) => {
      finish = resolve;
    }));
    renderWithRouter(<FavoritesPage />, {store});
    const link = await screen.findByRole('link', {name: target.title});
    const card = link.closest('article');
    if (!card) {
      throw new Error('Favorite row is missing');
    }
    within(card).getByRole('button').focus();
    await userEvent.keyboard('{Enter}');
    expect(screen.queryByRole('link', {name: target.title})).not.toBeInTheDocument();
    expect(mock.history.post).toHaveLength(1);
    expect(screen.getByLabelText(`В избранном: ${String(items.length - 1)}`)).toBeInTheDocument();
    expect(document.title).toBe(`Six Cities - Favorites (${String(items.length - 1)})`);
    const heading = screen.getByRole('heading', {name: position === 'last' ? 'Nothing yet saved' : 'Saved listing'});
    expect(heading).toHaveFocus();
    finish([500, {}]);
    await screen.findByRole('link', {name: target.title});
    expect(screen.getByLabelText(`В избранном: ${String(items.length)}`)).toBeInTheDocument();
    expect(document.title).toBe(`Six Cities - Favorites (${String(items.length)})`);
    expect(screen.getAllByRole('article').map((article) => within(article).getByRole('link').textContent)).toEqual(items.map((item) => item.title));
    expect(screen.getByRole('region', {name: target.city.name})).toContainElement(screen.getByRole('link', {name: target.title}));
    await waitFor(() => {
      expect(store.getState().notifications).toHaveLength(1);
    });
    expect(within(screen.getByRole('link', {name: target.title}).closest('article') ?? document.body).getByRole('button')).toBeEnabled();
  });
});
