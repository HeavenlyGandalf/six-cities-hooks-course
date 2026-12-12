import {act, render, screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {createMemoryRouter} from 'react-router';
import {describe, expect, it} from 'vitest';
import App from '../components/app/app';
import {createAppRoutes} from '../components/app/router';
import {createAPI} from '../services/api';
import {createStore} from '../store/store';
import {checkAuth} from '../store/user/thunks';
import {authInfo} from '../mocks/user';
import {fullOffers} from '../mocks/offer';
import {mockOfferApi} from '../mocks/mock-offer-api';

const [offer] = fullOffers;
function setup() {
  const api = createAPI();
  const mock = mockOfferApi(api);
  const store = createStore(api);
  store.dispatch(checkAuth.pending('session', undefined));
  store.dispatch(checkAuth.fulfilled(authInfo, 'session', undefined));
  const router = createMemoryRouter(createAppRoutes(store), {initialEntries: [`/offer/${offer.id}`]});
  render(<App router={router} store={store} />);
  return {mock, store};
}

describe('production favorite fetcher', () => {
  it('keeps rapid click intent through the action coordinator without reloading the offer', async () => {
    const {mock, store} = setup();
    await screen.findByRole('heading', {name: offer.title});
    const button = document.querySelector<HTMLButtonElement>('.offer-summary__bookmark');
    expect(button).not.toBeNull();
    let finish: ((response: [number, typeof offer]) => void) | undefined;
    const next = !offer.isFavorite;
    mock.onPost(`/favorite/${offer.id}/${next ? '1' : '0'}`).reply(() => new Promise((resolve) => {
      finish = resolve;
    }));
    mock.onPost(`/favorite/${offer.id}/${offer.isFavorite ? '1' : '0'}`).reply(200, offer);
    const user = userEvent.setup();
    if (!button) {
      throw new Error('Missing bookmark button');
    }
    const getCount = mock.history.get.length;
    await user.click(button);
    await waitFor(() => {
      expect(mock.history.post).toHaveLength(1);
    });
    await user.click(button);
    await waitFor(() => {
      expect(store.getState().favorites.sync.intents[offer.id]?.desired).toBe(offer.isFavorite);
    });
    await act(async () => {
      finish?.([200, {...offer, isFavorite: next}]);
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(mock.history.post).toHaveLength(2);
    });
    await waitFor(() => {
      expect(button).toHaveAttribute('aria-busy', 'false');
    });
    expect(button).toHaveAttribute('aria-pressed', String(offer.isFavorite));
    expect(mock.history.get).toHaveLength(getCount);
  });

  it('rolls back failed favorite action and shows the coordinator error without GET', async () => {
    const {mock} = setup();
    await screen.findByRole('heading', {name: offer.title});
    const button = document.querySelector<HTMLButtonElement>('.offer-summary__bookmark');
    if (!button) {
      throw new Error('Missing bookmark button');
    }
    const getCount = mock.history.get.length;
    mock.onPost().reply(500);
    await userEvent.setup().click(button);
    await waitFor(() => {
      expect(mock.history.post).toHaveLength(1);
    });
    await waitFor(() => {
      expect(button).toHaveAttribute('aria-busy', 'false');
    });
    expect(button).toHaveAttribute('aria-pressed', String(offer.isFavorite));
    expect(document.querySelector('.toast-region')).not.toBeEmptyDOMElement();
    expect(mock.history.get).toHaveLength(getCount);
  });
});
