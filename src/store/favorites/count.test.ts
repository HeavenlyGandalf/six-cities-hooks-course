import {describe, expect, it} from 'vitest';
import {createStore} from '../store';
import {offers} from '../../mocks/offers';
import {fillOffers} from '../offers/offers';
import {fetchOffers} from '../offers/api-actions';
import {selectFavoriteCount} from '../offers/selectors';
import {sessionEnded} from '../user/session';
import {fetchFavorites, toggleFavorite} from './thunks';

const change = {offerId: offers[1].id, status: true};
describe('favorite count membership', () => {
  it('reconciles the authoritative favorite list with different public cache flags and absent records', () => {
    const store = createStore();
    store.dispatch(fillOffers([{...offers[0], isFavorite: true}]));
    store.dispatch(fetchFavorites.pending('favorites', undefined));
    store.dispatch(fetchFavorites.fulfilled([{...offers[1], isFavorite: true}], 'favorites', undefined));
    expect(store.getState().offers.offers[0].isFavorite).toBe(false);
    expect(selectFavoriteCount(store.getState())).toBe(1);
  });
  it('counts an absent detail id immediately, rolls back, and keeps its flag across an older public GET', () => {
    const store = createStore();
    store.dispatch(fetchOffers.pending('public', undefined));
    store.dispatch(toggleFavorite.pending('add', change));
    expect(selectFavoriteCount(store.getState())).toBe(1);
    store.dispatch(fetchOffers.fulfilled([], 'public', undefined));
    expect(selectFavoriteCount(store.getState())).toBe(1);
    store.dispatch(toggleFavorite.rejected(null, 'add', change, {kind: 'server', message: 'Failure'}));
    expect(selectFavoriteCount(store.getState())).toBe(0);
  });
  it('preserves pending toggles and rejects superseded or old-session favorites snapshots', () => {
    const store = createStore();
    store.dispatch(fillOffers([{...offers[0], isFavorite: false}]));
    store.dispatch(fetchFavorites.pending('old', undefined));
    store.dispatch(fetchFavorites.pending('new', undefined));
    store.dispatch(toggleFavorite.pending('add', change));
    store.dispatch(fetchFavorites.fulfilled([], 'new', undefined));
    expect(selectFavoriteCount(store.getState())).toBe(1);
    store.dispatch(fetchFavorites.fulfilled([{...offers[0], isFavorite: true}], 'old', undefined));
    expect(selectFavoriteCount(store.getState())).toBe(1);
    store.dispatch(sessionEnded());
    store.dispatch(fetchFavorites.fulfilled([{...offers[0], isFavorite: true}], 'new', undefined));
    expect(selectFavoriteCount(store.getState())).toBe(0);
  });
});
