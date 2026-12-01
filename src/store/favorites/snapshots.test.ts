import {describe, expect, it} from 'vitest';
import {createStore} from '../store';
import {offers} from '../../mocks/offers';
import {fullOffers} from '../../mocks/offer';
import {fetchOffers} from '../offers/api-actions';
import {fetchOffer, fetchNearby} from '../offer/thunks';
import {fetchFavorites} from './thunks';

const failure = {kind: 'server' as const, message: 'Failure'};
describe('favorite fetch snapshot lifecycle', () => {
  it('clears completed, rejected, aborted, and superseded keys while preserving an active request', () => {
    const store = createStore();
    for (let index = 0; index < 5; index++) {
      const old = `old-${String(index)}`;
      const current = `current-${String(index)}`;
      store.dispatch(fetchFavorites.pending(old, undefined));
      store.dispatch(fetchFavorites.pending(current, undefined));
      store.dispatch(fetchFavorites.fulfilled([], old, undefined));
      expect(store.getState().favorites.sync.snapshots).toEqual({[current]: store.getState().favorites.sync.revision});
      store.dispatch(fetchFavorites.rejected(null, current, undefined, failure));
      store.dispatch(fetchOffers.pending(old, undefined));
      store.dispatch(fetchOffers.pending(current, undefined));
      store.dispatch(fetchOffers.rejected(null, old, undefined, failure));
      store.dispatch(fetchOffers.fulfilled(offers, current, undefined));
      store.dispatch(fetchOffer.pending(old, offers[0].id));
      store.dispatch(fetchOffer.pending(current, offers[0].id));
      store.dispatch(fetchOffer.fulfilled(fullOffers[0], old, offers[0].id));
      store.dispatch(fetchOffer.rejected({name: 'AbortError', message: 'Aborted'}, current, offers[0].id));
      store.dispatch(fetchNearby.pending(old, offers[0].id));
      store.dispatch(fetchNearby.pending(current, offers[0].id));
      store.dispatch(fetchNearby.rejected(null, old, offers[0].id, failure));
      store.dispatch(fetchNearby.fulfilled(offers, current, offers[0].id));
      expect(Object.keys(store.getState().favorites.sync.snapshots)).toEqual([]);
      expect(Object.keys(store.getState().offers.sync.snapshots)).toEqual([]);
      expect(Object.keys(store.getState().offer.sync.snapshots)).toEqual([]);
    }
  });
});
