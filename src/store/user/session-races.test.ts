import MockAdapter from 'axios-mock-adapter';
import {afterEach, expect, it} from 'vitest';
import {APIRoute, AuthStatus, RequestStatus} from '../../const';
import {authInfo} from '../../mocks/user';
import {offers} from '../../mocks/offers';
import {createAPI} from '../../services/api';
import {dropToken, getToken, saveToken} from '../../services/token';
import {fetchOffers} from '../offers/api-actions';
import {fillOffers} from '../offers/offers';
import {createStore} from '../store';
import {checkAuth, login, logout} from './thunks';

afterEach(dropToken);

it('finishes public offers when the startup guest check returns 401 first', async () => {
  const api = createAPI();
  const mock = new MockAdapter(api);
  let finishOffers = (_reply: [number, typeof offers]): void => {
    throw new Error('Request has not started');
  };
  mock.onGet(APIRoute.Offers).reply(() => new Promise((resolve) => {
    finishOffers = resolve;
  }));
  mock.onGet(APIRoute.Login).reply(401);
  const store = createStore(api);
  const request = store.dispatch(fetchOffers());
  await store.dispatch(checkAuth());
  finishOffers([200, offers]);
  await request;
  expect(store.getState().offers.status).toBe(RequestStatus.Success);
  expect(store.getState().offers.offers).toHaveLength(offers.length);
  expect(store.getState().offers.offers.every((offer) => !offer.isFavorite)).toBe(true);
  expect(mock.history.get.filter((config) => config.url === APIRoute.Offers)).toHaveLength(1);
  mock.restore();
});

it('does not let a superseded offers 401 revoke a newer login', async () => {
  const api = createAPI();
  const mock = new MockAdapter(api);
  let finishOldOffers = (_reply: [number, object]): void => {
    throw new Error('Request has not started');
  };
  mock.onGet(APIRoute.Offers).replyOnce(() => new Promise((resolve) => {
    finishOldOffers = resolve;
  }));
  mock.onGet(APIRoute.Offers).reply(200, offers);
  mock.onGet(APIRoute.Login).networkError();
  mock.onPost(APIRoute.Login).reply(200, authInfo);
  saveToken('expired');
  const store = createStore(api);
  const oldRequest = store.dispatch(fetchOffers());
  await store.dispatch(checkAuth());
  await store.dispatch(login({email: authInfo.email, password: 'abc1'}));
  finishOldOffers([401, {}]);
  await oldRequest;
  expect(store.getState().user.authStatus).toBe(AuthStatus.Auth);
  expect(getToken()).toBe(authInfo.token);
  mock.restore();
});

it('keeps a settled public list usable when logout finishes before an authenticated refresh', async () => {
  const api = createAPI();
  const mock = new MockAdapter(api);
  let finishOffers = (_reply: [number, typeof offers]): void => {
    throw new Error('Request has not started');
  };
  mock.onGet(APIRoute.Offers).reply(() => new Promise((resolve) => {
    finishOffers = resolve;
  }));
  mock.onPost(APIRoute.Login).reply(200, authInfo);
  mock.onDelete(APIRoute.Logout).reply(204);
  const store = createStore(api);
  store.dispatch(fillOffers(offers));
  await store.dispatch(login({email: authInfo.email, password: 'abc1'}));
  await store.dispatch(logout());
  finishOffers([200, offers]);
  // The refresh is started inside login; drain its response and reducer work.
  await new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
  expect(store.getState().offers.status).toBe(RequestStatus.Success);
  expect(store.getState().user.authStatus).toBe(AuthStatus.NoAuth);
  expect(store.getState().offers.offers.every((offer) => !offer.isFavorite)).toBe(true);
  mock.restore();
});

it('clears the profile when a session recheck fails on the network', async () => {
  const api = createAPI();
  const mock = new MockAdapter(api);
  mock.onPost(APIRoute.Login).reply(200, authInfo);
  mock.onGet(APIRoute.Offers).reply(200, offers);
  mock.onGet(APIRoute.Login).networkError();
  const store = createStore(api);
  await store.dispatch(login({email: authInfo.email, password: 'abc1'}));
  await store.dispatch(checkAuth());
  expect(store.getState().user.authStatus).toBe(AuthStatus.NoAuth);
  expect(store.getState().user.profile).toBeNull();
  mock.restore();
});

it('preserves the authenticated profile when a recheck is aborted', async () => {
  const api = createAPI();
  const mock = new MockAdapter(api);
  mock.onPost(APIRoute.Login).reply(200, authInfo);
  mock.onGet(APIRoute.Offers).reply(200, offers);
  mock.onGet(APIRoute.Login).reply(() => new Promise(() => { /* Await cancellation. */ }));
  const store = createStore(api);
  await store.dispatch(login({email: authInfo.email, password: 'abc1'}));
  const request = store.dispatch(checkAuth());
  request.abort();
  await request;
  expect(store.getState().user.authStatus).toBe(AuthStatus.Auth);
  expect(store.getState().user.profile?.email).toBe(authInfo.email);
  mock.restore();
});

it('keeps the latest login profile and token when an older login finishes last', async () => {
  const api = createAPI();
  const mock = new MockAdapter(api);
  let finishOld = (_reply: [number, typeof authInfo]): void => {
    throw new Error('Request has not started');
  };
  mock.onPost(APIRoute.Login).replyOnce(() => new Promise((resolve) => {
    finishOld = resolve;
  }));
  const current = {...authInfo, email: 'current@example.com', token: 'current-token'};
  mock.onPost(APIRoute.Login).reply(200, current);
  mock.onGet(APIRoute.Offers).reply(200, offers);
  const store = createStore(api);
  const old = store.dispatch(login({email: authInfo.email, password: 'abc1'}));
  await store.dispatch(login({email: current.email, password: 'abc1'}));
  finishOld([200, authInfo]);
  await old;
  expect(store.getState().user.profile?.email).toBe(current.email);
  expect(getToken()).toBe(current.token);
  expect(mock.history.get.filter((config) => config.url === APIRoute.Offers)).toHaveLength(1);
  expect(store.getState().notifications).toEqual([]);
  mock.restore();
});

it('preserves the current user when an old logout rejects after a newer login', async () => {
  const api = createAPI();
  const mock = new MockAdapter(api);
  let finishLogout = (_reply: [number, object]): void => {
    throw new Error('Request has not started');
  };
  mock.onDelete(APIRoute.Logout).reply(() => new Promise((resolve) => {
    finishLogout = resolve;
  }));
  mock.onPost(APIRoute.Login).reply(200, authInfo);
  mock.onGet(APIRoute.Offers).reply(200, offers);
  const store = createStore(api);
  const old = store.dispatch(logout());
  await store.dispatch(login({email: authInfo.email, password: 'abc1'}));
  const user = store.getState().user;
  finishLogout([503, {}]);
  await old;
  expect(store.getState().user).toBe(user);
  expect(getToken()).toBe(authInfo.token);
  mock.restore();
});
