import {describe, expect, it} from 'vitest';
import {createStore} from '../store';
import {fetchOffers} from '../offers/api-actions';
import {sessionEnded} from '../user/session';
import {changeCity} from './city';
import {selectCity} from './selectors';

describe('city domain', () => {
  it('has seven independent domains and preserves identity for unknown actions', () => {
    const store = createStore();
    const other = createStore();
    const initial = store.getState();
    expect(Object.keys(initial).sort()).toEqual(['city', 'favorites', 'notifications', 'offer', 'offers', 'reviews', 'user']);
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
});
