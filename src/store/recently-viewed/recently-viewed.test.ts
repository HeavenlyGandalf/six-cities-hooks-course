import {describe, expect, it} from 'vitest';
import {createStore} from '../store';
import {recordRecentlyViewed, restoreRecentlyViewed} from './recently-viewed';
import {selectRecentlyViewedOffers} from './selectors';
import {fillOffers} from '../offers/offers';
import {offers} from '../../mocks/offers';

describe('recently viewed domain', () => {
  it('moves repeated visits to the front, limits history and ignores blank IDs', () => {
    const store = createStore();
    for (const id of ['z', 'a', 'b', 'c', 'd']) {
      store.dispatch(recordRecentlyViewed(id));
    }
    expect(store.getState().recentlyViewed.ids).toEqual(['d', 'c', 'b', 'a']);
    store.dispatch(recordRecentlyViewed('b'));
    expect(store.getState().recentlyViewed.ids).toEqual(['b', 'd', 'c', 'a']);
    store.dispatch(recordRecentlyViewed('b'));
    expect(store.getState().recentlyViewed.ids).toEqual(['b', 'd', 'c', 'a']);
    expect(store.getState().recentlyViewed.pending).toHaveLength(7);
    const state = store.getState();
    store.dispatch(recordRecentlyViewed(' '));
    expect(store.getState()).toBe(state);
  });

  it('normalizes inbound IDs and preserves identity for unchanged restoration', () => {
    const store = createStore();
    store.dispatch(restoreRecentlyViewed(['', 'a', 'a', ' ', 'b', 'c', 'd', 'e']));
    expect(store.getState().recentlyViewed).toEqual({ids: ['a', 'b', 'c', 'd'], initialized: true});
    const state = store.getState();
    store.dispatch(restoreRecentlyViewed(['a', 'b', 'c', 'd']));
    expect(store.getState()).toBe(state);
  });

  it('keeps unknown IDs while catalog loads and selects fresh cards in history order', () => {
    const store = createStore();
    const [first, second] = offers;
    store.dispatch(restoreRecentlyViewed([second.id, 'unknown', first.id]));
    expect(selectRecentlyViewedOffers(store.getState())).toEqual([]);
    expect(store.getState().recentlyViewed.ids).toContain('unknown');
    store.dispatch(fillOffers(offers));
    expect(selectRecentlyViewedOffers(store.getState())).toEqual([second, first]);
    const updated = {...first, price: first.price + 1, isFavorite: !first.isFavorite};
    store.dispatch(fillOffers([updated, second]));
    expect(selectRecentlyViewedOffers(store.getState())).toEqual([second, updated]);
  });
});
