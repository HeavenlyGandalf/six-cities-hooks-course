import {act, renderHook, waitFor} from '@testing-library/react';
import {Provider} from 'react-redux';
import {MemoryRouter, useLocation} from 'react-router';
import type {ReactNode} from 'react';
import MockAdapter from 'axios-mock-adapter';
import {describe, expect, it} from 'vitest';
import {createAPI} from '../../services/api';
import {createStore} from '../../store/store';
import {fillOffers} from '../../store/offers/offers';
import {selectFavoriteCount} from '../../store/offers/selectors';
import {fetchFavorites} from '../../store/favorites/thunks';
import {fetchOffers} from '../../store/offers/api-actions';
import {login, logout} from '../../store/user/thunks';
import {sessionEnded} from '../../store/user/session';
import {saveToken, getToken} from '../../services/token';
import {offers} from '../../mocks/offers';
import {fullOffers} from '../../mocks/offer';
import {authInfo} from '../../mocks/user';
import {useAppSelector} from '../use-app-store/use-app-store';
import {useOptimisticFavorite} from './use-optimistic-favorite';

function setup(authenticated = true) {
  const api = createAPI();
  const mock = new MockAdapter(api);
  const store = createStore(api);
  function authenticate(id: string) {
    store.dispatch(login.pending(id, {email: '', password: ''}));
    store.dispatch(login.fulfilled(authInfo, id, {email: '', password: ''}));
  }
  if (authenticated) {
    authenticate('auth');
  }
  store.dispatch(fillOffers(offers.map((offer) => ({...offer, isFavorite: false}))));
  const queue: {status: boolean; finish: (code?: number, value?: boolean) => void}[] = [];
  const server = new Map<string, boolean>();
  mock.onPost().reply((config) => new Promise((resolve) => {
    const parts = config.url?.split('/') ?? [];
    const id = parts[2];
    const status = parts[3] === '1';
    queue.push({status, finish: (code = 200, value = status) => {
      if (code === 200) {
        server.set(id, value);
      }
      resolve([code, {...fullOffers[0], id, isFavorite: value}]);
    }});
  }));
  function wrapper({children}: {children: ReactNode}) {
    return <Provider store={store}><MemoryRouter>{children}</MemoryRouter></Provider>;
  }
  const mount = (id = offers[0].id) => renderHook(() => {
    const value = useAppSelector((state) => state.offers.offers.find((offer) => offer.id === id)?.isFavorite ?? false);
    return {...useOptimisticFavorite(id, value), path: useLocation().pathname};
  }, {wrapper});
  return {store, mock, queue, server, mount, authenticate};
}

describe('useOptimisticFavorite public behavior', () => {
  it('accepts a differing server confirmation without repeating an unchanged intent', async () => {
    const {store, mock, queue, mount} = setup();
    const {result} = mount();
    act(() => {
      result.current.toggle();
    });
    await act(async () => {
      queue[0].finish(200, false); await Promise.resolve();
    });
    expect(mock.history.post).toHaveLength(1);
    expect(result.current).toMatchObject({isFavorite: false, isPending: false});
    expect(selectFavoriteCount(store.getState())).toBe(0);
    expect(store.getState().notifications).toHaveLength(0);
  });

  it('uses a fresh server base after a settled toggle and inverts that base on the next click', async () => {
    const {store, queue, mount} = setup();
    const {result} = mount();
    act(() => {
      result.current.toggle();
    });
    await act(async () => {
      queue[0].finish(); await Promise.resolve();
    });
    expect(result.current).toMatchObject({isFavorite: true, isPending: false});
    const snapshot = offers.map((offer) => ({...offer, isFavorite: false}));
    act(() => {
      store.dispatch(fetchOffers.pending('fresh', undefined));
      store.dispatch(fetchOffers.fulfilled(snapshot, 'fresh', undefined));
    });
    expect(result.current.isFavorite).toBe(false);
    act(() => {
      result.current.toggle();
    });
    expect(queue[1].status).toBe(true);
    expect(result.current.isFavorite).toBe(true);
    await act(async () => {
      queue[1].finish(); await Promise.resolve();
    });
    expect(result.current).toMatchObject({isFavorite: true, isPending: false});
  });

  it.each([2, 3])('serializes %s same-tick clicks, updates count immediately and leaves server at the last intent', async (clicks) => {
    const {store, queue, server, mount} = setup();
    const {result} = mount();
    act(() => {
      for (let index = 0; index < clicks; index++) {
        result.current.toggle();
      }
    });
    expect(result.current.isFavorite).toBe(clicks % 2 === 1);
    expect(selectFavoriteCount(store.getState())).toBe(clicks % 2);
    expect(result.current.isPending).toBe(true);
    expect(queue).toHaveLength(1);
    await act(async () => {
      queue[0].finish();
      await Promise.resolve();
    });
    if (clicks === 2) {
      expect(queue).toHaveLength(2);
      expect(result.current.isFavorite).toBe(false);
      await act(async () => {
        queue[1].finish();
        await Promise.resolve();
      });
    }
    expect(server.get(offers[0].id)).toBe(clicks % 2 === 1);
    expect(result.current.isPending).toBe(false);
  });

  it('rolls a failed last removal back to the last server confirmation, with one toast and a working retry', async () => {
    const {store, queue, server, mount} = setup();
    const {result} = mount();
    act(() => {
      result.current.toggle(); result.current.toggle();
    });
    await act(async () => {
      queue[0].finish();
      await Promise.resolve();
    });
    expect(queue).toHaveLength(2);
    await act(async () => {
      queue[1].finish(500);
      await Promise.resolve();
    });
    expect(result.current).toMatchObject({isFavorite: true, isPending: false});
    expect(selectFavoriteCount(store.getState())).toBe(1);
    expect(server.get(offers[0].id)).toBe(true);
    expect(store.getState().notifications).toHaveLength(1);
    act(() => {
      result.current.toggle();
    });
    await act(async () => {
      queue[2].finish();
      await Promise.resolve();
    });
    expect(result.current.isFavorite).toBe(false);
    expect(server.get(offers[0].id)).toBe(false);
  });

  it('does not lose a newer intent or toast on an earlier failed request', async () => {
    const {store, queue, mount} = setup();
    const {result} = mount();
    act(() => {
      result.current.toggle(); result.current.toggle(); result.current.toggle();
    });
    await act(async () => {
      queue[0].finish(500);
      await Promise.resolve();
    });
    expect(result.current).toMatchObject({isFavorite: true, isPending: true});
    expect(queue).toHaveLength(2);
    expect(store.getState().notifications).toHaveLength(0);
    await act(async () => {
      queue[1].finish();
      await Promise.resolve();
    });
    expect(result.current).toMatchObject({isFavorite: true, isPending: false});
  });

  it('rolls back only a failed id while another id remains pending and succeeds', async () => {
    const {store, queue, mount} = setup();
    const first = mount();
    const second = mount(offers[1].id);
    act(() => {
      first.result.current.toggle(); second.result.current.toggle();
    });
    expect(selectFavoriteCount(store.getState())).toBe(2);
    await act(async () => {
      queue[0].finish(500); await Promise.resolve();
    });
    expect(first.result.current).toMatchObject({isFavorite: false, isPending: false});
    expect(second.result.current).toMatchObject({isFavorite: true, isPending: true});
    expect(selectFavoriteCount(store.getState())).toBe(1);
    expect(store.getState().notifications).toHaveLength(1);
    await act(async () => {
      queue[1].finish(); await Promise.resolve();
    });
    expect(second.result.current).toMatchObject({isFavorite: true, isPending: false});
    expect(first.result.current.isFavorite).toBe(false);
    expect(selectFavoriteCount(store.getState())).toBe(1);
    expect(store.getState().notifications).toHaveLength(1);
  });

  it('shares one queue across consumers and remounts, preserves intent over GET and runs different ids independently', async () => {
    const {store, queue, server, mount} = setup();
    const first = mount();
    const duplicate = mount();
    const other = mount(offers[1].id);
    act(() => {
      first.result.current.toggle();
    });
    expect(duplicate.result.current).toMatchObject({isFavorite: true, isPending: true});
    first.unmount();
    const returned = mount();
    expect(returned.result.current.isPending).toBe(true);
    const snapshot = offers.map((offer) => ({...offer, isFavorite: false}));
    act(() => {
      store.dispatch(fetchOffers.pending('get', undefined));
      store.dispatch(fetchOffers.fulfilled(snapshot, 'get', undefined));
      store.dispatch(fetchFavorites.pending('favorites', undefined));
      store.dispatch(fetchFavorites.fulfilled([], 'favorites', undefined));
      duplicate.result.current.toggle();
      other.result.current.toggle();
    });
    expect(returned.result.current.isFavorite).toBe(false);
    expect(other.result.current.isFavorite).toBe(true);
    expect(queue).toHaveLength(2);
    await act(async () => {
      queue[1].finish(); queue[0].finish();
      await Promise.resolve();
    });
    expect(queue).toHaveLength(3);
    await act(async () => {
      queue[2].finish();
      await Promise.resolve();
    });
    expect(server.get(offers[0].id)).toBe(false);
    expect(server.get(offers[1].id)).toBe(true);
    expect(returned.result.current.isPending).toBe(false);
  });

  it('stops queued writes when a deferred logout starts and permits a new click after logout fails', async () => {
    const {store, mock, queue, mount} = setup();
    let finishLogout: (response: [number, object]) => void = () => {
      throw new Error('Logout did not start');
    };
    mock.onDelete('/logout').reply(() => new Promise((resolve) => {
      finishLogout = resolve;
    }));
    const {result} = mount();
    act(() => {
      result.current.toggle(); result.current.toggle();
    });
    const logoutRequest = store.dispatch(logout());
    await act(async () => {
      queue[0].finish(); await Promise.resolve();
    });
    expect(queue).toHaveLength(1);
    expect(result.current).toMatchObject({isFavorite: true, isPending: false});
    act(() => {
      result.current.toggle();
    });
    expect(queue).toHaveLength(1);
    await act(async () => {
      finishLogout([500, {}]); await logoutRequest;
    });
    expect(store.getState().user.authStatus).toBe('auth');
    act(() => {
      result.current.toggle();
    });
    expect(queue).toHaveLength(2);
    expect(queue[1].status).toBe(false);
    await act(async () => {
      queue[1].finish(); await Promise.resolve();
    });
    expect(result.current).toMatchObject({isFavorite: false, isPending: false});
  });

  it.each([200, 401])('drops old ownership across logout/login and ignores old %s completion', async (code) => {
    const {store, queue, mount, authenticate} = setup();
    const {result} = mount();
    act(() => {
      result.current.toggle(); result.current.toggle();
    });
    act(() => {
      store.dispatch(sessionEnded());
      authenticate('new');
      saveToken('new-token');
    });
    act(() => {
      result.current.toggle();
    });
    const newIntent = store.getState().favorites.sync.intents[offers[0].id];
    const newRequest = store.getState().favorites.sync.pending[offers[0].id];
    expect(result.current).toMatchObject({isFavorite: true, isPending: true});
    await act(async () => {
      queue[0].finish(code);
      await Promise.resolve();
    });
    expect(queue).toHaveLength(2);
    expect(store.getState().favorites.sync.intents[offers[0].id]).toEqual(newIntent);
    expect(store.getState().favorites.sync.pending[offers[0].id]).toEqual(newRequest);
    expect(result.current).toMatchObject({isFavorite: true, isPending: true});
    expect(getToken()).toBe('new-token');
    expect(store.getState().user.authStatus).toBe('auth');
    expect(store.getState().notifications).toHaveLength(0);
    await act(async () => {
      queue[1].finish(); await Promise.resolve();
    });
    expect(result.current).toMatchObject({isFavorite: true, isPending: false});
    expect(selectFavoriteCount(store.getState())).toBe(1);
  });

  it('redirects guests without POST and ends the current session on 401', async () => {
    const guest = setup(false);
    const {result} = guest.mount();
    act(() => {
      result.current.toggle();
    });
    expect(result.current.path).toBe('/login');
    expect(guest.queue).toHaveLength(0);
    const authenticated = setup();
    const view = authenticated.mount();
    act(() => {
      view.result.current.toggle();
    });
    await act(async () => {
      authenticated.queue[0].finish(401);
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(authenticated.store.getState().user.authStatus).toBe('no-auth');
    });
    expect(view.result.current.isPending).toBe(false);
    expect(selectFavoriteCount(authenticated.store.getState())).toBe(0);
  });
});
