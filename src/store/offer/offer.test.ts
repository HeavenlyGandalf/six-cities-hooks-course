import MockAdapter from 'axios-mock-adapter';
import {describe, expect, it} from 'vitest';
import {createAPI, setApiSessionToken} from '../../services/api';
import {createStore} from '../store';
import {fullOffers} from '../../mocks/offer';
import {offers} from '../../mocks/offers';
import {RequestStatus} from '../../const';
import {sessionEnded} from '../user/session';
import {login, checkAuth} from '../user/thunks';
import {authInfo} from '../../mocks/user';
import {saveToken, getToken} from '../../services/token';
import {fetchOffer, fetchNearby} from './thunks';

const [offer, other] = fullOffers;
const unauthorized = {kind: 'unauthorized' as const, message: 'Expired'};
function setup() {
  const api = createAPI();
  const mock = new MockAdapter(api);
  return {api, store: createStore(api), mock};
}
describe('offer server state', () => {
  it('loads detail and nearby through separate GETs', async () => {
    const {store, mock} = setup();
    mock.onGet(`/offers/${offer.id}`).reply(200, offer);
    mock.onGet(`/offers/${offer.id}/nearby`).reply(200, offers);
    const detail = store.dispatch(fetchOffer(offer.id));
    const nearby = store.dispatch(fetchNearby(offer.id));
    expect(store.getState().offer.status).toBe(RequestStatus.Loading);
    await Promise.all([detail, nearby]);
    expect(store.getState().offer).toMatchObject({offerId: offer.id, data: offer, nearby: offers, status: 'success', nearbyStatus: 'success'});
    expect(mock.history.get).toHaveLength(2);
  });

  it('clears old data and ignores late detail and nearby for another id', () => {
    const {store} = setup();
    store.dispatch(fetchOffer.pending('a', offer.id));
    store.dispatch(fetchNearby.pending('near-a', offer.id));
    store.dispatch(fetchOffer.fulfilled(offer, 'a', offer.id));
    store.dispatch(fetchOffer.pending('b', other.id));
    store.dispatch(fetchNearby.pending('near-b', other.id));
    store.dispatch(fetchOffer.fulfilled(offer, 'a', offer.id));
    store.dispatch(fetchNearby.fulfilled(offers, 'near-a', offer.id));
    expect(store.getState().offer).toMatchObject({offerId: other.id, data: null, nearby: [], status: 'loading'});
    store.dispatch(fetchOffer.fulfilled(other, 'b', other.id));
    expect(store.getState().offer.data).toEqual(other);
  });

  it('rejects older requests for the same id, including their errors and 401', () => {
    const {store} = setup();
    saveToken('current');
    for (const thunk of [fetchOffer, fetchNearby]) {
      store.dispatch(thunk.pending('old', offer.id));
      store.dispatch(thunk.pending('new', offer.id));
      store.dispatch(thunk.rejected(null, 'old', offer.id, unauthorized));
    }
    store.dispatch(fetchOffer.fulfilled({...offer, title: 'Old'}, 'old', offer.id));
    store.dispatch(fetchNearby.fulfilled(offers, 'old', offer.id));
    expect(store.getState().offer).toMatchObject({data: null, nearby: [], status: 'loading', nearbyStatus: 'loading'});
    expect(getToken()).toBe('current');
  });

  it.each([404, 500])('handles detail HTTP %s without a toast', async (status) => {
    const {store, mock} = setup();
    mock.onGet(`/offers/${offer.id}`).reply(status);
    await store.dispatch(fetchOffer(offer.id));
    expect(store.getState().offer.status).toBe(status === 404 ? 'not-found' : 'error');
    expect(store.getState().notifications).toEqual([]);
  });

  it('handles nearby failure and cancellation without a toast', async () => {
    const {store, mock} = setup();
    mock.onGet(`/offers/${offer.id}/nearby`).networkError();
    await store.dispatch(fetchNearby(offer.id));
    expect(store.getState().offer.nearbyStatus).toBe('error');
    mock.onGet(`/offers/${offer.id}`).reply(() => new Promise(() => { /* Запрос остаётся в ожидании до abort. */ }));
    const request = store.dispatch(fetchOffer(offer.id));
    request.abort();
    await request;
    expect(store.getState().offer).toMatchObject({status: 'idle', error: null});
    expect(store.getState().notifications).toEqual([]);
  });

  it('does not restore favorite flags from the ended session', () => {
    const {store} = setup();
    store.dispatch(fetchOffer.pending('detail', offer.id));
    store.dispatch(fetchNearby.pending('nearby', offer.id));
    store.dispatch(sessionEnded());
    store.dispatch(fetchOffer.fulfilled({...offer, isFavorite: true}, 'detail', offer.id));
    store.dispatch(fetchNearby.fulfilled(offers.map((item) => ({...item, isFavorite: true})), 'nearby', offer.id));
    expect(store.getState().offer.data?.isFavorite).toBe(false);
    expect(store.getState().offer.nearby.every((item) => !item.isFavorite)).toBe(true);
    store.dispatch(sessionEnded());
    expect(store.getState().offer.data?.isFavorite).toBe(false);
  });

  it('ignores late 401 after a new login while current 401 ends the session', () => {
    const {api, store} = setup();
    store.dispatch(fetchOffer.pending('old', offer.id));
    store.dispatch(fetchNearby.pending('old-nearby', offer.id));
    store.dispatch(login.pending('login', {email: 'new@example.com', password: 'a1'}));
    const {token: _token, ...profile} = authInfo;
    store.dispatch(login.fulfilled(profile, 'login', {email: 'new@example.com', password: 'a1'}));
    saveToken('new');
    setApiSessionToken(api, 'new');
    store.dispatch(fetchOffer.rejected(null, 'old', offer.id, unauthorized));
    store.dispatch(fetchNearby.rejected(null, 'old-nearby', offer.id, unauthorized));
    expect(store.getState().user.authStatus).toBe('auth');
    expect(getToken()).toBe('new');
    store.dispatch(fetchOffer.pending('current', offer.id));
    store.dispatch(fetchOffer.rejected(null, 'current', offer.id, unauthorized));
    expect(store.getState().user.authStatus).toBe('no-auth');
    expect(getToken()).toBeNull();
  });

  it('does not end a session for an aborted 401', () => {
    const {store} = setup();
    store.dispatch(checkAuth.pending('auth', undefined));
    const {token: _token, ...profile} = authInfo;
    store.dispatch(checkAuth.fulfilled(profile, 'auth', undefined));
    store.dispatch(fetchOffer.pending('current', offer.id));
    store.dispatch(fetchOffer.rejected({name: 'AbortError', message: 'Aborted'}, 'current', offer.id, unauthorized));
    expect(store.getState().user.authStatus).toBe('auth');
  });
  it('passes the nearby abort signal and clears request ownership without a toast', async () => {
    const {store, mock} = setup();
    mock.onGet(`/offers/${offer.id}`).reply(200, offer);
    await store.dispatch(fetchOffer(offer.id));
    let signal: unknown;
    mock.onGet(`/offers/${offer.id}/nearby`).reply((config) => {
      signal = config.signal;
      return new Promise(() => { /* Await cancellation. */ });
    });
    const request = store.dispatch(fetchNearby(offer.id));
    expect(store.getState().offer.nearbyStatus).toBe(RequestStatus.Loading);
    request.abort();
    await request;
    expect(signal).toMatchObject({aborted: true});
    expect(store.getState().offer.data).toEqual(offer);
    expect(store.getState().offer.status).toBe(RequestStatus.Success);
    expect(store.getState().offer).toMatchObject({nearby: [], nearbyStatus: RequestStatus.Idle, nearbyRequestId: null, error: null});
    expect(store.getState().notifications).toEqual([]);
    mock.restore();
  });
});
