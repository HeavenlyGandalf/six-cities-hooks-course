import {expect, it} from 'vitest';
import {offers} from '../../mocks/offers';
import {groupByCity} from '../../utils/offers';
import {createStore} from '../store';
import {changeCity} from '../city/city';
import {selectFavoriteGroups, selectFavorites} from './selectors';
import {fetchFavorites} from './thunks';

it('memoizes favorite groups in first-appearance order with immutable items', () => {
  const store = createStore();
  expect(selectFavoriteGroups(store.getState())).toEqual([]);
  const items = offers.map((offer) => ({...offer, isFavorite: true}));
  store.dispatch(fetchFavorites.pending('request', undefined));
  store.dispatch(fetchFavorites.fulfilled(items, 'request', undefined));
  const state = store.getState();
  const snapshot = structuredClone(state.favorites.items);
  const groups = selectFavoriteGroups(state);
  expect(groups).toEqual(groupByCity(selectFavorites(state)));
  const computations = selectFavoriteGroups.recomputations();
  store.dispatch(changeCity('Hamburg'));
  expect(selectFavoriteGroups(store.getState())).toBe(groups);
  expect(selectFavoriteGroups.recomputations()).toBe(computations);
  expect(state.favorites.items).toEqual(snapshot);
  store.dispatch(fetchFavorites.pending('next', undefined));
  store.dispatch(fetchFavorites.fulfilled([], 'next', undefined));
  expect(selectFavoriteGroups(store.getState())).toEqual([]);
  expect(selectFavoriteGroups(store.getState())).not.toBe(groups);
});
