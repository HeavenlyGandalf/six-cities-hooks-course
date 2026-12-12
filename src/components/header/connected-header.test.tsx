import {act, render, screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import MockAdapter from 'axios-mock-adapter';
import {createMemoryRouter} from 'react-router';
import {afterEach, expect, it, vi} from 'vitest';
import {APIRoute, AuthStatus, AuthText} from '../../const';
import {authInfo} from '../../mocks/user';
import {offers} from '../../mocks/offers';
import {createAPI} from '../../services/api';
import {dropToken, getToken, saveToken} from '../../services/token';
import {createStore} from '../../store/store';
import {fetchOffers} from '../../store/offers/api-actions';
import {checkAuth} from '../../store/user/thunks';
import App from '../app/app';
import {createAppRoutes} from '../app/router';

vi.mock('../map/map', () => ({default: () => <div />}));
afterEach(dropToken);

async function authenticatedFavorites() {
  const api = createAPI();
  const mock = new MockAdapter(api);
  mock.onGet(APIRoute.Login).reply(200, authInfo);
  mock.onGet(APIRoute.Offers).reply(200, offers);
  mock.onGet(APIRoute.Favorite).reply(200, offers.filter((item) => item.isFavorite));
  saveToken(authInfo.token);
  const store = createStore(api);
  await store.dispatch(checkAuth());
  await store.dispatch(fetchOffers());
  const router = createMemoryRouter(createAppRoutes(store), {initialEntries: ['/favorites']});
  render(<App router={router} store={store} />);
  return {mock, store, router};
}

it('signs out through the connected button and leaves the private route', async () => {
  const {mock, store, router} = await authenticatedFavorites();
  let finishLogout = (_reply: [number]): void => {
    throw new Error('Request has not started');
  };
  mock.onDelete(APIRoute.Logout).reply(() => new Promise((resolve) => {
    finishLogout = resolve;
  }));
  const button = screen.getByRole('button', {name: 'Sign out'});
  await userEvent.click(button);
  expect(button).toBeDisabled();
  expect(mock.history.delete).toHaveLength(1);
  expect(mock.history.delete[0].headers?.['X-Token']).toBe(authInfo.token);
  await act(async () => {
    finishLogout([204]);
    await Promise.resolve();
  });
  await screen.findByRole('heading', {name: 'Sign in'});
  expect(router.state.location.pathname).toBe('/login');
  expect(getToken()).toBeNull();
  expect(store.getState().user.authStatus).toBe(AuthStatus.NoAuth);
  expect(store.getState().user.profile).toBeNull();
  expect(store.getState().offers.offers.every((offer) => !offer.isFavorite)).toBe(true);
  mock.restore();
});

it('retains the authenticated header and error notification when logout fails', async () => {
  const {mock, store, router} = await authenticatedFavorites();
  mock.onDelete(APIRoute.Logout).reply(503);
  await userEvent.click(screen.getByRole('button', {name: 'Sign out'}));
  expect(await screen.findByRole('alert')).toHaveTextContent(AuthText.LogoutError);
  expect(screen.getByRole('button', {name: 'Sign out'})).toBeEnabled();
  expect(store.getState().user.authStatus).toBe(AuthStatus.Auth);
  await act(() => router.navigate('/'));
  await waitFor(() => {
    expect(screen.getByRole('alert')).toHaveTextContent(AuthText.LogoutError);
  });
  expect(getToken()).toBe(authInfo.token);
  mock.restore();
});
