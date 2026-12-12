import MockAdapter from 'axios-mock-adapter';
import {expect, it} from 'vitest';
import {APIRoute, AuthText} from '../../const';
import {authInfo} from '../../mocks/user';
import {offers} from '../../mocks/offers';
import {createAPI} from '../../services/api';
import {createStore} from '../store';
import {login, logout} from './thunks';

it('suppresses a stale logout failure but still reports the current logout failure', async () => {
  const api = createAPI();
  const mock = new MockAdapter(api);
  let finish: ((response: [number, object]) => void) | undefined;
  mock.onDelete(APIRoute.Logout).replyOnce(() => new Promise((resolve) => {
    finish = resolve;
  }));
  mock.onDelete(APIRoute.Logout).reply(503);
  mock.onPost(APIRoute.Login).reply(200, authInfo);
  mock.onGet(APIRoute.Offers).reply(200, offers);
  const store = createStore(api);
  const old = store.dispatch(logout());
  await store.dispatch(login({email: authInfo.email, password: 'abc1'}));
  finish?.([503, {}]);
  await old;
  expect(store.getState().notifications).toEqual([]);
  await store.dispatch(logout());
  expect(store.getState().notifications).toEqual([expect.objectContaining({message: AuthText.LogoutError})]);
  mock.restore();
});
