import {describe, expect, it} from 'vitest';
import {createStore} from '../store';
import {fetchOffers} from '../offers/api-actions';
import {sessionEnded} from '../user/session';
import {changeCity, saveCatalogSnapshot, clearCatalogSnapshot, saveScrollPosition} from './city';
import {selectCity, selectCatalogSnapshot, selectScrollPosition} from './selectors';

describe('city domain', () => {
  it('has eight independent domains and preserves identity for unknown actions', () => {
    const store = createStore();
    const other = createStore();
    const initial = store.getState();
    expect(Object.keys(initial).sort()).toEqual(['city', 'favorites', 'notifications', 'offer', 'offers', 'recentlyViewed', 'reviews', 'user']);
    store.dispatch({type: 'unknown'});
    expect(store.getState()).toBe(initial);
    store.dispatch(changeCity('Hamburg'));
    expect(selectCity(store.getState())).toBe('Hamburg');
    expect(store.getState().offers).toBe(initial.offers);
    expect(selectCity(other.getState())).toBe('Paris');
  });

  it.each(['success', 'error', 'abort'] as const)('preserves city through request %s and logout', (result) => {
    const store = createStore();
    store.dispatch(changeCity('Amsterdam'));
    const city = store.getState().city;
    store.dispatch(fetchOffers.pending('request', undefined));
    if (result === 'success') {
      store.dispatch(fetchOffers.fulfilled([], 'request', undefined));
    } else {
      store.dispatch(fetchOffers.rejected({name: result === 'abort' ? 'AbortError' : 'Error', message: result}, 'request', undefined));
    }
    store.dispatch(sessionEnded());
    expect(store.getState().city).toBe(city);
    expect(selectCity(store.getState())).toBe('Amsterdam');
  });
  it('stores snapshots and scroll by independent keys and clears only the chosen snapshot', () => {
    const store = createStore();
    const paris = {listKey: 'paris-list', ids: ['first'], pageCount: 1, scrollY: 120};
    const hamburg = {listKey: 'hamburg-list', ids: ['second'], pageCount: 2, scrollY: 340};
    store.dispatch(saveCatalogSnapshot({key: 'paris', snapshot: paris}));
    store.dispatch(saveCatalogSnapshot({key: 'hamburg', snapshot: hamburg}));
    store.dispatch(saveScrollPosition({key: 'paris', scrollY: 510}));
    store.dispatch(saveScrollPosition({key: 'hamburg', scrollY: 720}));
    expect(selectCatalogSnapshot(store.getState(), 'paris')).toEqual(paris);
    expect(selectCatalogSnapshot(store.getState(), 'hamburg')).toEqual(hamburg);
    store.dispatch(saveCatalogSnapshot({key: 'paris', snapshot: {...paris, scrollY: 180}}));
    expect(selectScrollPosition(store.getState(), 'paris')).toBe(510);
    expect(selectCatalogSnapshot(store.getState(), 'paris')?.scrollY).toBe(180);
    store.dispatch(saveScrollPosition({key: 'paris', scrollY: 630}));
    expect(selectCatalogSnapshot(store.getState(), 'paris')?.scrollY).toBe(180);
    store.dispatch(clearCatalogSnapshot('paris'));
    expect(selectCatalogSnapshot(store.getState(), 'paris')).toBeUndefined();
    expect(selectCatalogSnapshot(store.getState(), 'hamburg')).toEqual(hamburg);
    expect(selectScrollPosition(store.getState(), 'paris')).toBe(630);
    expect(selectScrollPosition(store.getState(), 'hamburg')).toBe(720);
  });
});
