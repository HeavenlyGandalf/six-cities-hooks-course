import {describe, expect, it} from 'vitest';
import {SortType} from '../../const';
import {offers} from '../../mocks/offers';
import {filterByTitle, sortOffers} from '../../utils/offers';
import {createStore} from '../store';
import {changeCity} from '../city/city';
import {favoriteIntent} from '../favorites/intent';
import {fillOffers} from './offers';
import {selectFavoriteCount, selectFilteredOffers} from './selectors';

describe('derived offers selectors', () => {
  it('matches city, normalized query and every sort without mutating the catalog', () => {
    const store = createStore();
    store.dispatch(fillOffers(offers));
    const state = store.getState();
    const before = structuredClone(state.offers.offers);
    for (const sort of Object.values(SortType)) {
      for (const city of ['Paris', 'Amsterdam', 'Hamburg'] as const) {
        for (const query of ['', '  WOOD ', 'no matching title']) {
          expect(selectFilteredOffers(state, city, query, sort)).toEqual(sortOffers(filterByTitle(offers.filter((offer) => offer.city.name === city), query), sort));
        }
      }
    }
    expect(state.offers.offers).toEqual(before);
  });

  it('reuses references and recomputes only when selector inputs change', () => {
    const store = createStore();
    store.dispatch(fillOffers(offers));
    const select = () => selectFilteredOffers(store.getState(), 'Paris', 'unique query', SortType.Popular);
    const first = select();
    const computations = selectFilteredOffers.recomputations();
    store.dispatch(changeCity('Hamburg'));
    expect(select()).toBe(first);
    expect(select()).toBe(first); // Same invocation used during a local hover render.
    expect(selectFilteredOffers.recomputations()).toBe(computations);
    expect(selectFilteredOffers(store.getState(), 'Paris', '', SortType.Popular)).not.toBe(first);
    expect(selectFilteredOffers(store.getState(), 'Hamburg', '', SortType.Popular)).not.toBe(first);
    expect(selectFilteredOffers(store.getState(), 'Paris', '', SortType.PriceAscending)).not.toBe(first);
    store.dispatch(fillOffers([...offers]));
    expect(select()).not.toBe(first);
  });

  it('counts absent favorite ids once while respecting catalog membership', () => {
    const store = createStore();
    store.dispatch(fillOffers(offers));
    const initial = selectFavoriteCount(store.getState());
    const computations = selectFavoriteCount.recomputations();
    store.dispatch(changeCity('Cologne'));
    expect(selectFavoriteCount(store.getState())).toBe(initial);
    expect(selectFavoriteCount.recomputations()).toBe(computations);
    const intent = (offerId: string, status: boolean) => favoriteIntent({offerId, status, owner: 'owner', confirmed: false});
    store.dispatch(intent('absent', true));
    store.dispatch(intent('absent', true));
    expect(selectFavoriteCount(store.getState())).toBe(initial + 1);
    const visible = offers[0];
    store.dispatch(intent(visible.id, true));
    expect(selectFavoriteCount(store.getState())).toBe(initial + 2);
    store.dispatch(intent('absent', false));
    expect(selectFavoriteCount(store.getState())).toBe(initial + 1);
  });
});
