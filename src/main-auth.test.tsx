import {act, screen} from '@testing-library/react';
import MockAdapter from 'axios-mock-adapter';
import * as ReactDOMClient from 'react-dom/client';
import {expect, it, vi} from 'vitest';
import {APIRoute, ROOT_ELEMENT_ID} from './const';
import {authInfo} from './mocks/user';
import {saveToken, dropToken} from './services/token';
import {offers} from './mocks/offers';
import * as apiService from './services/api';

vi.mock('react-dom/client', {spy: true});

vi.mock('./components/map/map', () => ({default: () => <div />}));

it('loads offers once when startup restores a saved session', async () => {
  const api = apiService.createAPI();
  const mock = new MockAdapter(api);
  const serverOffer = {...offers[0], title: 'Offer returned by the startup API request'};
  mock.onGet(APIRoute.Login).reply(200, authInfo);
  saveToken(authInfo.token);
  mock.onGet(APIRoute.Offers).reply(200, [serverOffer]);
  const apiFactory = vi.spyOn(apiService, 'createAPI').mockReturnValue(api);
  const createRoot = vi.mocked(ReactDOMClient.createRoot);
  const container = document.createElement('div');
  container.id = ROOT_ELEMENT_ID;
  document.body.append(container);
  window.history.replaceState(null, '', '/');

  try {
    await act(async () => {
      await import('./main');
    });

    expect(await screen.findByRole('link', {name: serverOffer.title})).toBeInTheDocument();
    expect(mock.history.get.filter((request) => request.url === APIRoute.Offers)).toHaveLength(1);
    expect(mock.history.get.filter((request) => request.url === APIRoute.Login)).toHaveLength(1);
    expect(mock.history.get[0].url).toBe(APIRoute.Login);
    expect(apiFactory).toHaveBeenCalledTimes(1);
  } finally {
    act(() => {
      const rootResult = createRoot.mock.results[0];
      if (rootResult.type === 'return') {
        rootResult.value.unmount();
      }
    });
    dropToken();
    container.remove();
    createRoot.mockRestore();
    apiFactory.mockRestore();
    mock.restore();
  }
});
