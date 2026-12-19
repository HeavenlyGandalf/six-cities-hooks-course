import {afterEach, describe, expect, it} from 'vitest';
import MockAdapter from 'axios-mock-adapter';
import {createAsyncThunk} from '@reduxjs/toolkit';
import {APIRoute, AuthStatus, RequestStatus} from '../../const';
import {createAPI} from '../../services/api';
import {getToken, saveToken, dropToken} from '../../services/token';
import {authInfo} from '../../mocks/user';
import {offers} from '../../mocks/offers';
import {createStore} from '../store';
import {fetchOffers} from '../offers/api-actions';
import {fetchFavorites} from '../favorites/thunks';
import {fillOffers} from '../offers/offers';
import {checkAuth, login, logout} from './thunks';
import {sessionEnded} from './session';
import {removeNotification} from '../notifications/notifications';

function setup() {
  const api = createAPI();
  const mock = new MockAdapter(api);
  mock.onGet(APIRoute.Offers).reply(200, offers);
  return {mock, store: createStore(api)};
}
afterEach(dropToken);
describe('session lifecycle', () => {
  it('starts unknown, confirms a session without exposing its token, and refreshes offers', async () => {
    const {mock, store} = setup();
    mock.onGet(APIRoute.Login).reply(200, authInfo);
    expect(store.getState().user.authStatus).toBe(AuthStatus.Unknown);
    await store.dispatch(checkAuth());
    expect(store.getState().user.authStatus).toBe(AuthStatus.Auth);
    expect(store.getState().user.profile).not.toHaveProperty('token');
    expect(mock.history.get.filter((request) => request.url === APIRoute.Offers)).toHaveLength(1);
  });
  it('keeps requests bound to the confirmed login until session synchronization', async () => {
    const {mock, store} = setup();
    mock.onPost(APIRoute.Login).reply(200, authInfo);
    await store.dispatch(login({email: authInfo.email, password: 'abc1'}));
    expect(getToken()).toBe(authInfo.token);
    expect(mock.history.get[0].headers?.['X-Token']).toBe(authInfo.token);
    saveToken('changed');
    await store.dispatch(fetchOffers());
    expect(mock.history.get.at(-1)?.headers?.['X-Token']).toBe(authInfo.token);
  });
  it('keeps a saved token on a quiet network check failure', async () => {
    const {mock, store} = setup();
    saveToken('saved');
    mock.onGet(APIRoute.Login).networkError();
    await store.dispatch(checkAuth());
    expect(store.getState().user.authStatus).toBe(AuthStatus.NoAuth);
    expect(getToken()).toBe('saved');
    expect(store.getState().notifications).toEqual([]);
  });
  it('clears profile, token and favorite flags for any unauthorized thunk', async () => {
    const {mock, store} = setup();
    mock.onPost(APIRoute.Login).reply(200, authInfo);
    await store.dispatch(login({email: authInfo.email, password: 'abc1'}));
    store.dispatch(fillOffers(offers));
    const unauthorized = createAsyncThunk('other/action', (_, {rejectWithValue}) => rejectWithValue({kind: 'unauthorized'}));
    await store.dispatch(unauthorized());
    expect(getToken()).toBeNull();
    expect(store.getState().user.profile).toBeNull();
    expect(store.getState().offers.offers.every((offer) => !offer.isFavorite)).toBe(true);
  });
  it('preserves the session on failed logout and creates a removable toast', async () => {
    const {mock, store} = setup();
    mock.onPost(APIRoute.Login).reply(200, authInfo);
    await store.dispatch(login({email: authInfo.email, password: 'abc1'}));
    mock.onDelete(APIRoute.Logout).reply(503);
    await store.dispatch(logout());
    expect(store.getState().user.authStatus).toBe(AuthStatus.Auth);
    expect(getToken()).toBe(authInfo.token);
    const [toast] = store.getState().notifications;
    expect(toast.message).toContain('sign out');
    store.dispatch(removeNotification(toast.id));
    expect(store.getState().notifications).toEqual([]);
  });
  it('ends a successful logout and rejects late auth and favorite responses', async () => {
    const {mock, store} = setup();
    let finishLogin: ((reply: [number, typeof authInfo]) => void) | undefined;
    let finishOffers: ((reply: [number, typeof offers]) => void) | undefined;
    mock.onPost(APIRoute.Login).reply(() => new Promise((resolve) => {
      finishLogin = resolve;
    }));
    mock.onGet(APIRoute.Offers).reply(() => new Promise((resolve) => {
      finishOffers = resolve;
    }));
    mock.onDelete(APIRoute.Logout).reply(204);
    const authRequest = store.dispatch(login({email: authInfo.email, password: 'abc1'}));
    const offersRequest = store.dispatch(fetchOffers());
    await store.dispatch(logout());
    finishLogin?.([200, authInfo]);
    finishOffers?.([200, offers]);
    await Promise.all([authRequest, offersRequest]);
    expect(getToken()).toBeNull();
    expect(store.getState().user.authStatus).toBe(AuthStatus.NoAuth);
    expect(store.getState().user.profile).toBeNull();
    expect(store.getState().offers.offers).toEqual(offers.map((offer) => ({...offer, isFavorite: false})));
    expect(store.getState().offers.status).toBe(RequestStatus.Success);
  });
  it('ignores canceled auth and creates no notification', async () => {
    const {mock, store} = setup();
    store.dispatch(sessionEnded());
    mock.onPost(APIRoute.Login).reply(() => new Promise(() => { /* Keep the request pending until cancellation or cleanup. */ }));
    const request = store.dispatch(login({email: authInfo.email, password: 'abc1'}));
    request.abort();
    await request;
    expect(store.getState().user.status).toBe(RequestStatus.Idle);
    expect(store.getState().notifications).toEqual([]);
  });
  it('aborts logout without losing the authenticated profile or token', async () => {
    const {mock, store} = setup();
    mock.onPost(APIRoute.Login).reply(200, authInfo);
    await store.dispatch(login({email: authInfo.email, password: 'abc1'}));
    store.dispatch(fillOffers(offers));
    store.dispatch(fetchFavorites.pending('favorites', undefined));
    store.dispatch(fetchFavorites.fulfilled(offers, 'favorites', undefined));
    const before = store.getState();
    const profile = store.getState().user.profile;
    let signal: unknown;
    mock.onDelete(APIRoute.Logout).reply((config) => {
      signal = config.signal;
      return new Promise(() => { /* Await cancellation. */ });
    });
    const request = store.dispatch(logout());
    expect(store.getState().user.requestId).toBe(request.requestId);
    request.abort();
    await request;
    expect(signal).toMatchObject({aborted: true});
    expect(store.getState().user).toMatchObject({authStatus: AuthStatus.Auth, profile, status: RequestStatus.Idle, requestId: null});
    expect(getToken()).toBe(authInfo.token);
    expect(store.getState().favorites.items).toEqual(before.favorites.items);
    expect(store.getState().offers.offers).toEqual(before.offers.offers);
    expect(store.getState().notifications).toEqual([]);
    mock.restore();
  });
});
