import {afterEach, expect, it} from 'vitest';
import MockAdapter from 'axios-mock-adapter';
import {APIRoute, AuthStatus} from '../../const';
import {createAPI} from '../../services/api';
import {getToken, saveToken} from '../../services/token';
import {authInfo} from '../../mocks/user';
import {offers} from '../../mocks/offers';
import {createStore} from '../store';
import {fillOffers} from '../offers/offers';
import {logout, synchronizeSession} from './thunks';

afterEach(() => {
  localStorage.clear();
});

function setup() {
  saveToken('token-a');
  const api = createAPI();
  const mock = new MockAdapter(api);
  mock.onGet(APIRoute.Offers).reply(200, []);
  const store = createStore(api);
  store.dispatch(fillOffers(offers.map((offer) => ({...offer, isFavorite: true}))));
  return {api, mock, store};
}

it('keeps the old request identity until a changed token has been synchronized', async () => {
  const {api, mock, store} = setup();
  mock.onPost('/probe').reply(200, {});
  saveToken('token-b');
  await api.post('/probe');
  expect(mock.history.post[0].headers?.['X-Token']).toBe('token-a');
  mock.onGet(APIRoute.Login).reply(200, {...authInfo, token: 'token-b', email: 'b@example.com'});
  await store.dispatch(synchronizeSession());
  await api.post('/probe');
  expect(mock.history.post[1].headers?.['X-Token']).toBe('token-b');
  expect(store.getState().user.profile?.email).toBe('b@example.com');
  mock.restore();
});

it('ignores a late verification response after another account change', async () => {
  const {mock, store} = setup();
  let finishB: (reply: [number, typeof authInfo]) => void = () => undefined;
  mock.onGet(APIRoute.Login).replyOnce(() => new Promise((resolve) => {
    finishB = resolve;
  }));
  const userC = {...authInfo, email: 'c@example.com', token: 'token-c'};
  mock.onGet(APIRoute.Login).reply(200, userC);
  saveToken('token-b');
  const first = store.dispatch(synchronizeSession());
  expect(store.getState().user.authStatus).toBe(AuthStatus.Unknown);
  expect(store.getState().offers.offers.every((offer) => !offer.isFavorite)).toBe(true);
  saveToken('token-c');
  await store.dispatch(synchronizeSession());
  finishB([200, {...authInfo, email: 'b@example.com', token: 'token-b'}]);
  await first;
  expect(store.getState().user.profile?.email).toBe(userC.email);
  expect(getToken()).toBe('token-c');
  mock.restore();
});

it('does not erase another tabs token when the old logout completes', async () => {
  const {mock, store} = setup();
  let finish: (reply: [number, object]) => void = () => undefined;
  mock.onDelete(APIRoute.Logout).reply(() => new Promise((resolve) => {
    finish = resolve;
  }));
  mock.onGet(APIRoute.Login).reply(200, {...authInfo, token: 'token-b', email: 'b@example.com'});
  const pending = store.dispatch(logout());
  saveToken('token-b');
  finish([204, {}]);
  await pending;
  expect(getToken()).toBe('token-b');
  await store.dispatch(synchronizeSession());
  expect(store.getState().user.profile?.email).toBe('b@example.com');
  mock.restore();
});

it('clears private data and uses public requests after another tab logs out', async () => {
  const {mock, store} = setup();
  localStorage.clear();
  await store.dispatch(synchronizeSession());
  expect(store.getState().user.authStatus).toBe(AuthStatus.NoAuth);
  expect(store.getState().favorites.items).toEqual([]);
  expect(store.getState().offers.offers.every((offer) => !offer.isFavorite)).toBe(true);
  expect(mock.history.get.at(-1)?.headers?.['X-Token']).toBeUndefined();
  mock.restore();
});


it('treats an empty token as a guest session', async () => {
  const {mock, store} = setup();
  saveToken('');
  await store.dispatch(synchronizeSession());
  expect(store.getState().user.authStatus).toBe(AuthStatus.NoAuth);
  expect(mock.history.get.every((request) => request.url === APIRoute.Offers)).toBe(true);
  mock.restore();
});
