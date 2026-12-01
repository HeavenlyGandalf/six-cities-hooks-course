import {describe, expect, it} from 'vitest';
import {createStore} from '../store';
import {offers} from '../../mocks/offers';
import {fetchFavorites, toggleFavorite} from './thunks';
import {selectFavorites} from './selectors';

describe('favorites rollback across a list refresh', () => {
  it('restores a removed row at its original position when GET omits it during the POST', () => {
    const store = createStore();
    const items = offers.map((offer) => ({...offer, isFavorite: true}));
    const change = {offerId: items[1].id, status: false};
    store.dispatch(fetchFavorites.pending('initial', undefined));
    store.dispatch(fetchFavorites.fulfilled(items, 'initial', undefined));
    store.dispatch(toggleFavorite.pending('remove', change));
    store.dispatch(fetchFavorites.pending('refresh', undefined));
    store.dispatch(fetchFavorites.fulfilled(items.filter((item) => item.id !== change.offerId), 'refresh', undefined));
    store.dispatch(toggleFavorite.rejected(null, 'remove', change, {kind: 'server', message: 'Failure'}));
    expect(selectFavorites(store.getState())).toEqual(items);
  });
  it('keeps a restored row when the older GET omits it after the failed removal', () => {
    const store = createStore();
    const items = offers.map((offer) => ({...offer, isFavorite: true}));
    const change = {offerId: items[1].id, status: false};
    store.dispatch(fetchFavorites.pending('initial', undefined));
    store.dispatch(fetchFavorites.fulfilled(items, 'initial', undefined));
    store.dispatch(fetchFavorites.pending('refresh', undefined));
    store.dispatch(toggleFavorite.pending('remove', change));
    store.dispatch(toggleFavorite.rejected(null, 'remove', change, {kind: 'server', message: 'Failure'}));
    store.dispatch(fetchFavorites.fulfilled(items.filter((item) => item.id !== change.offerId), 'refresh', undefined));
    expect(selectFavorites(store.getState())).toEqual(items);
  });

});
