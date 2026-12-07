import MockAdapter from 'axios-mock-adapter';
import {describe, expect, it} from 'vitest';
import {createAPI} from '../../services/api';
import {offers} from '../../mocks/offers';
import {fullOffers} from '../../mocks/offer';
import {authInfo} from '../../mocks/user';
import {createStore} from '../store';
import {fillOffers} from '../offers/offers';
import {fetchOffers} from '../offers/api-actions';
import {fetchOffer, fetchNearby} from '../offer/thunks';
import {login} from '../user/thunks';
import {sessionEnded} from '../user/session';
import {saveToken, getToken} from '../../services/token';
import {selectFavoriteCount} from '../offers/selectors';
import {fetchFavorites, toggleFavorite} from './thunks';
import {selectFavorites} from './selectors';

const preview = {...offers[0], isFavorite: true};
const detail = {...fullOffers[0], isFavorite: true};
const change = {offerId: preview.id, status: false};
function setup() {
  const api = createAPI();
  const mock = new MockAdapter(api);
  const store = createStore(api);
  store.dispatch(login.pending('auth', {email: '', password: ''}));
  store.dispatch(login.fulfilled(authInfo, 'auth', {email: '', password: ''}));
  store.dispatch(fillOffers([preview, {...offers[1], isFavorite: true}]));
  store.dispatch(fetchOffer.pending('detail', detail.id));
  store.dispatch(fetchOffer.fulfilled(detail, 'detail', detail.id));
  store.dispatch(fetchNearby.pending('near', detail.id));
  store.dispatch(fetchNearby.fulfilled([preview], 'near', detail.id));
  store.dispatch(fetchFavorites.pending('list', undefined));
  store.dispatch(fetchFavorites.fulfilled([preview, {...offers[1], isFavorite: true}], 'list', undefined));
  return {store, mock};
}
describe('server favorites', () => {
  it('one lifecycle updates all consumers immediately, blocks duplicate POST, preserves fields and row order on rollback', async () => {
    const {store, mock} = setup();
    let finish: (response: [number, object]) => void = () => {
      throw new Error('Request did not start');
    };
    mock.onPost(`/favorite/${preview.id}/0`).reply(() => new Promise((resolve) => {
      finish = resolve;
    }));
    const request = store.dispatch(toggleFavorite(change));
    expect(selectFavoriteCount(store.getState())).toBe(1);
    expect(store.getState().offer.data).toEqual({...detail, isFavorite: false});
    expect(store.getState().offer.nearby[0]).toEqual({...preview, isFavorite: false});
    expect(selectFavorites(store.getState()).map((item) => item.id)).toEqual([offers[1].id]);
    const duplicate = await store.dispatch(toggleFavorite({...change, status: true}));
    expect(toggleFavorite.rejected.match(duplicate) && duplicate.meta.condition).toBe(true);
    expect(mock.history.post).toHaveLength(1);
    finish([500, {}]);
    await request;
    expect(selectFavoriteCount(store.getState())).toBe(2);
    expect(store.getState().offer.data).toEqual(detail);
    expect(selectFavorites(store.getState()).map((item) => item.id)).toEqual([preview.id, offers[1].id]);
    expect(store.getState().notifications).toHaveLength(1);
    expect(store.getState().favorites.sync.pending[preview.id]).toBeUndefined();
  });

  it('accepts the returned flag without overwriting preview or detail fields and permits a retry', async () => {
    const {store, mock} = setup();
    mock.onPost(`/favorite/${preview.id}/0`).reply(200, {...detail, title: 'Do not replace', isFavorite: false});
    await store.dispatch(toggleFavorite(change));
    expect(store.getState().offers.offers[0]).toEqual({...preview, isFavorite: false});
    expect(store.getState().offer.data).toEqual({...detail, isFavorite: false});
    mock.onPost(`/favorite/${preview.id}/1`).reply(200, detail);
    await store.dispatch(toggleFavorite({...change, status: true}));
    expect(mock.history.post).toHaveLength(2);
    expect(selectFavoriteCount(store.getState())).toBe(2);
  });

  it('does not insert a POST response into the server favorites list', async () => {
    const {store, mock} = setup();
    store.dispatch(fetchFavorites.pending('empty', undefined));
    store.dispatch(fetchFavorites.fulfilled([], 'empty', undefined));
    mock.onPost(`/favorite/${preview.id}/1`).reply(200, detail);
    await store.dispatch(toggleFavorite({...change, status: true}));
    expect(selectFavorites(store.getState())).toEqual([]);
  });

  it('merges old GET snapshots with toggles that started or finished after those GETs', async () => {
    const {store, mock} = setup();
    store.dispatch(fetchFavorites.pending('old-list', undefined));
    store.dispatch(fetchOffers.pending('old-offers', undefined));
    store.dispatch(fetchOffer.pending('old-detail', preview.id));
    store.dispatch(fetchNearby.pending('old-near', preview.id));
    mock.onPost(`/favorite/${preview.id}/0`).reply(200, {...detail, isFavorite: false});
    await store.dispatch(toggleFavorite(change));
    store.dispatch(fetchFavorites.fulfilled([preview], 'old-list', undefined));
    store.dispatch(fetchOffers.fulfilled([preview], 'old-offers', undefined));
    store.dispatch(fetchOffer.fulfilled(detail, 'old-detail', preview.id));
    store.dispatch(fetchNearby.fulfilled([preview], 'old-near', preview.id));
    expect(selectFavorites(store.getState())).toEqual([]);
    expect(selectFavoriteCount(store.getState())).toBe(0);
    expect(store.getState().offer.data?.isFavorite).toBe(false);
    expect(store.getState().offer.nearby[0].isFavorite).toBe(false);
  });

  it('resets private data and ignores old-session POST success or 401 after a new login', () => {
    const {store} = setup();
    store.dispatch(toggleFavorite.pending('old-post', change));
    store.dispatch(fetchFavorites.pending('old-list', undefined));
    store.dispatch(sessionEnded());
    store.dispatch(login.pending('new-auth', {email: '', password: ''}));
    store.dispatch(login.fulfilled(authInfo, 'new-auth', {email: '', password: ''}));
    saveToken('new-token');
    store.dispatch(toggleFavorite.fulfilled(detail, 'old-post', change));
    store.dispatch(fetchFavorites.fulfilled([preview], 'old-list', undefined));
    store.dispatch(toggleFavorite.rejected(null, 'old-post', change, {kind: 'unauthorized', message: 'Expired'}));
    expect(getToken()).toBe('new-token');
    expect(store.getState().user.authStatus).toBe('auth');
    expect(selectFavoriteCount(store.getState())).toBe(0);
    expect(selectFavorites(store.getState())).toEqual([]);
    expect(store.getState().favorites.sync.pending).toEqual({});
  });

  it('guest dispatch makes no POST and current-session 401 clears all private state', async () => {
    const {store, mock} = setup();
    mock.onPost().reply(401);
    await store.dispatch(toggleFavorite(change));
    expect(store.getState().user.authStatus).toBe('no-auth');
    expect(selectFavoriteCount(store.getState())).toBe(0);
    expect(store.getState().offer.data?.isFavorite).toBe(false);
    expect(store.getState().favorites.items).toEqual([]);
    await store.dispatch(toggleFavorite(change));
    expect(mock.history.post).toHaveLength(1);
  });

  it('GET supports retry, ignores superseded responses, and aborts without a toast', async () => {
    const {store, mock} = setup();
    mock.onGet('/favorite').replyOnce(500);
    await store.dispatch(fetchFavorites());
    expect(store.getState().favorites.status).toBe('error');
    mock.onGet('/favorite').reply(200, [preview]);
    await store.dispatch(fetchFavorites());
    expect(selectFavorites(store.getState())).toEqual([preview]);
    store.dispatch(fetchFavorites.pending('old', undefined));
    store.dispatch(fetchFavorites.pending('new', undefined));
    store.dispatch(fetchFavorites.fulfilled([], 'old', undefined));
    expect(store.getState().favorites.status).toBe('loading');
    const request = store.dispatch(fetchFavorites());
    request.abort();
    await request;
    expect(store.getState().favorites.status).toBe('idle');
    expect(store.getState().notifications).toEqual([]);
  });
  it('rolls back an aborted direct toggle across slices and allows the next request', async () => {
    const {store, mock} = setup();
    const before = store.getState();
    let signal: unknown;
    mock.onPost(`/favorite/${preview.id}/0`).replyOnce((config) => {
      signal = config.signal;
      return new Promise(() => { /* Await cancellation. */ });
    });
    const request = store.dispatch(toggleFavorite(change));
    expect(selectFavoriteCount(store.getState())).toBe(1);
    expect(store.getState().offer.data?.isFavorite).toBe(false);
    expect(store.getState().offer.nearby[0].isFavorite).toBe(false);
    expect(selectFavorites(store.getState()).map((item) => item.id)).toEqual([offers[1].id]);
    request.abort();
    await request;
    expect(signal).toMatchObject({aborted: true});
    expect(store.getState().offers.offers).toEqual(before.offers.offers);
    expect(store.getState().offer.data).toEqual(before.offer.data);
    expect(store.getState().offer.nearby).toEqual(before.offer.nearby);
    expect(selectFavorites(store.getState())).toEqual(selectFavorites(before));
    expect(selectFavoriteCount(store.getState())).toBe(2);
    for (const slice of [store.getState().offers, store.getState().offer, store.getState().favorites]) {
      expect(slice.sync.pending[preview.id]).toBeUndefined();
    }
    expect(store.getState().notifications).toEqual([]);
    mock.onPost(`/favorite/${preview.id}/0`).reply(200, {...detail, isFavorite: false});
    const retry = await store.dispatch(toggleFavorite(change));
    expect(toggleFavorite.fulfilled.match(retry)).toBe(true);
    expect(mock.history.post).toHaveLength(2);
    expect(selectFavoriteCount(store.getState())).toBe(1);
    mock.restore();
  });
});
