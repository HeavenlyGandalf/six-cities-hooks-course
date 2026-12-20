import {act, render, waitFor} from '@testing-library/react';
import {afterEach, expect, it, vi} from 'vitest';
import {createMemoryRouter} from 'react-router';
import MockAdapter from 'axios-mock-adapter';
import {createAPI} from '../../services/api';
import {saveToken} from '../../services/token';
import {createStore} from '../../store/store';
import {checkAuth} from '../../store/user/thunks';
import {authInfo} from '../../mocks/user';
import {APIRoute, TOKEN_KEY} from '../../const';
import App from './app';

afterEach(() => {
  localStorage.clear();
});

it('clears the old profile and verifies a token changed in another tab', async () => {
  saveToken('token-a');
  const api = createAPI();
  const mock = new MockAdapter(api);
  mock.onGet(APIRoute.Offers).reply(200, []);
  const store = createStore(api);
  store.dispatch(checkAuth.pending('session-a', undefined));
  store.dispatch(checkAuth.fulfilled(authInfo, 'session-a', undefined));
  const nextUser = {...authInfo, email: 'another@example.com', token: 'token-b'};
  let finish: (reply: [number, typeof nextUser]) => void = () => undefined;
  mock.onGet(APIRoute.Login).reply(() => new Promise((resolve) => {
    finish = resolve;
  }));
  const router = createMemoryRouter([{path: '/', element: <p>Home</p>}]);
  const revalidate = vi.spyOn(router, 'revalidate');
  const view = render(<App router={router} store={store} />);
  act(() => {
    localStorage.setItem(TOKEN_KEY, 'token-b');
    window.dispatchEvent(new StorageEvent('storage', {
      key: TOKEN_KEY, oldValue: 'token-a', newValue: 'token-b', storageArea: localStorage,
    }));
  });
  expect(store.getState().user.profile).toBeNull();
  await waitFor(() => {
    expect(mock.history.get).toHaveLength(1);
  });
  await act(async () => {
    finish([200, nextUser]);
    await Promise.resolve();
  });
  await waitFor(() => {
    expect(store.getState().user.profile?.email).toBe(nextUser.email);
  });
  await waitFor(() => {
    expect(revalidate).toHaveBeenCalledTimes(1);
  });
  view.unmount();
  router.dispose();
  mock.restore();
});
