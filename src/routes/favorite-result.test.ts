import {afterEach, expect, it} from 'vitest';
import {RouterContextProvider} from 'react-router';
import MockAdapter from 'axios-mock-adapter';
import {createAPI} from '../services/api';
import {createStore} from '../store/store';
import {checkAuth} from '../store/user/thunks';
import {authInfo} from '../mocks/user';
import {requestFavoriteToggle} from '../store/favorites/thunks';
import {createOfferAction} from './offer-route';

afterEach(() => {
  localStorage.clear();
});

it('reports failure when the favorite API returns 500', async () => {
  const api = createAPI();
  const mock = new MockAdapter(api);
  mock.onPost().reply(500);
  const store = createStore(api);
  store.dispatch(checkAuth.pending('session', undefined));
  store.dispatch(checkAuth.fulfilled(authInfo, 'session', undefined));
  const data = new FormData();
  data.set('intent', 'favorite');
  data.set('offerId', 'offer');
  data.set('isFavorite', 'false');
  const request = new Request('http://localhost/mutations', {method: 'POST', body: data});
  const result = await createOfferAction(store)({
    request, params: {}, url: new URL(request.url), pattern: '/mutations', context: new RouterContextProvider(),
  });
  expect(result).toMatchObject({ok: false});
  expect(store.getState().notifications).toHaveLength(1);
  mock.restore();
});


it('waits for the shared favorite queue and reports its final failure to every caller', async () => {
  const api = createAPI();
  const mock = new MockAdapter(api);
  mock.onPost().reply(500);
  const store = createStore(api);
  store.dispatch(checkAuth.pending('session', undefined));
  store.dispatch(checkAuth.fulfilled(authInfo, 'session', undefined));
  const first = store.dispatch(requestFavoriteToggle('offer', false));
  const second = store.dispatch(requestFavoriteToggle('offer', false));
  const third = store.dispatch(requestFavoriteToggle('offer', false));
  await expect(Promise.all([first, second, third])).resolves.toEqual([false, false, false]);
  expect(mock.history.post).toHaveLength(2);
  expect(store.getState().notifications).toHaveLength(1);
  mock.restore();
});

it('reports success after a favorite has been confirmed', async () => {
  const api = createAPI();
  const mock = new MockAdapter(api);
  mock.onPost().reply(201, {id: 'offer', isFavorite: true});
  const store = createStore(api);
  store.dispatch(checkAuth.pending('session', undefined));
  store.dispatch(checkAuth.fulfilled(authInfo, 'session', undefined));
  await expect(store.dispatch(requestFavoriteToggle('offer', false))).resolves.toBe(true);
  expect(store.getState().notifications).toEqual([]);
  mock.restore();
});
