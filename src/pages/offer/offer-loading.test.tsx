import {Profiler} from 'react';
import {act, render, screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import MockAdapter from 'axios-mock-adapter';
import {createMemoryRouter} from 'react-router';
import {describe, expect, it} from 'vitest';
import {createAPI} from '../../services/api';
import {createStore} from '../../store/store';
import {sessionEnded} from '../../store/user/session';
import {checkAuth} from '../../store/user/thunks';
import {authInfo} from '../../mocks/user';
import {fetchOffer, fetchNearby} from '../../store/offer/thunks';
import {fetchReviews} from '../../store/reviews/thunks';
import {fullOffers} from '../../mocks/offer';
import {reviews} from '../../mocks/reviews';
import App from '../../components/app/app';
import {createAppRoutes} from '../../components/app/router';

const [offer, other] = fullOffers;
function setup() {
  const api = createAPI();
  const mock = new MockAdapter(api);
  const store = createStore(api);
  store.dispatch(sessionEnded());
  const router = createMemoryRouter(createAppRoutes(), {initialEntries: [`/offer/${offer.id}`]});
  const start = () => render(<App router={router} store={store} />);
  return {mock, store, router, start};
}
describe('offer loading, errors and navigation', () => {
  it('waits until all three responses are ready', async () => {
    const {mock, start} = setup();
    let finish: ((response: [number, typeof reviews]) => void) | undefined;
    mock.onGet(`/offers/${offer.id}`).reply(200, offer);
    mock.onGet(`/offers/${offer.id}/nearby`).reply(200, []);
    mock.onGet(`/comments/${offer.id}`).reply(() => new Promise((resolve) => {
      finish = resolve;
    }));
    start();
    await waitFor(() => {
      expect(mock.history.get).toHaveLength(3);
    });
    expect(screen.getByRole('status')).toHaveClass('loader');
    expect(screen.queryByRole('heading', {name: offer.title})).not.toBeInTheDocument();
    await act(async () => {
      finish?.([200, reviews]); await Promise.resolve();
    });
    expect(await screen.findByRole('heading', {name: offer.title})).toBeInTheDocument();
  });

  it.each(['detail', 'nearby', 'reviews'])('retries all data after a %s network error without a GET toast', async (part) => {
    const {mock, store, start} = setup();
    const path = part === 'reviews' ? `/comments/${offer.id}` : `/offers/${offer.id}${part === 'nearby' ? '/nearby' : ''}`;
    mock.onGet(path).networkErrorOnce();
    mock.onGet(`/offers/${offer.id}`).reply(200, offer);
    mock.onGet(`/offers/${offer.id}/nearby`).reply(200, []);
    mock.onGet(`/comments/${offer.id}`).reply(200, reviews);
    start();
    expect(await screen.findByRole('alert')).toHaveTextContent('Server is unavailable');
    expect(screen.queryByRole('heading', {name: offer.title})).not.toBeInTheDocument();
    expect(store.getState().notifications).toEqual([]);
    await userEvent.setup().click(screen.getByRole('button', {name: 'Try again'}));
    expect(await screen.findByRole('heading', {name: offer.title})).toBeInTheDocument();
    expect(mock.history.get).toHaveLength(6);
  });

  it('does not render A when its response arrives after navigation to B', async () => {
    const {mock, store, router, start} = setup();
    let finish: ((response: [number, typeof offer]) => void) | undefined;
    mock.onGet(`/offers/${offer.id}`).reply(() => new Promise((resolve) => {
      finish = resolve;
    }));
    mock.onGet(`/offers/${offer.id}/nearby`).reply(200, []);
    mock.onGet(`/comments/${offer.id}`).reply(200, reviews);
    mock.onGet(`/offers/${other.id}`).reply(200, other);
    mock.onGet(`/offers/${other.id}/nearby`).reply(200, []);
    mock.onGet(`/comments/${other.id}`).reply(200, []);
    start();
    await waitFor(() => {
      expect(mock.history.get).toHaveLength(3);
    });
    await act(() => router.navigate(`/offer/${other.id}`));
    expect(await screen.findByRole('heading', {name: other.title})).toBeInTheDocument();
    await act(async () => {
      finish?.([200, offer]); await Promise.resolve();
    });
    expect(screen.queryByRole('heading', {name: offer.title})).not.toBeInTheDocument();
    expect(store.getState().offer.data?.id).toBe(other.id);
    expect(store.getState().reviews).toMatchObject({offerId: other.id, data: []});
    expect(store.getState().notifications).toEqual([]);
  });

  it('replaces a previously loaded offer with the shared 404 page', async () => {
    const {mock, router, start} = setup();
    mock.onGet(`/offers/${offer.id}`).reply(200, offer);
    mock.onGet(`/offers/${offer.id}/nearby`).reply(200, []);
    mock.onGet(`/comments/${offer.id}`).reply(200, reviews);
    mock.onGet('/offers/missing').reply(404);
    mock.onGet('/offers/missing/nearby').reply(404);
    mock.onGet('/comments/missing').reply(404);
    start();
    await screen.findByRole('heading', {name: offer.title});
    await act(() => router.navigate('/offer/missing'));
    expect(await screen.findByRole('heading', {name: '404 Not Found'})).toBeInTheDocument();
    expect(screen.queryByRole('heading', {name: offer.title})).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
  it('waits for authoritative detail before auxiliary errors and then shows 404 directly', async () => {
    const {mock, store, start} = setup();
    let finish: ((response: [number]) => void) | undefined;
    mock.onGet(`/offers/${offer.id}`).reply(() => new Promise((resolve) => {
      finish = resolve;
    }));
    mock.onGet(`/offers/${offer.id}/nearby`).reply(404);
    mock.onGet(`/comments/${offer.id}`).reply(404);
    start();
    await waitFor(() => {
      expect(store.getState().offer.nearbyStatus).toBe('error');
      expect(store.getState().reviews.status).toBe('error');
    });
    expect(screen.queryByRole('button', {name: 'Try again'})).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveClass('loader');
    await act(async () => {
      finish?.([404]);
      await Promise.resolve();
    });
    expect(await screen.findByRole('heading', {name: '404 Not Found'})).toBeInTheDocument();
    expect(screen.queryByRole('button', {name: 'Try again'})).not.toBeInTheDocument();
  });

  it('commits a loader before passive effects on a new mount with cached success for the same id', () => {
    const {mock, store, router} = setup();
    const {token: _token, ...profile} = authInfo;
    store.dispatch(checkAuth.pending('auth', undefined));
    store.dispatch(checkAuth.fulfilled(profile, 'auth', undefined));
    store.dispatch(fetchOffer.pending('cached-detail', offer.id));
    store.dispatch(fetchOffer.fulfilled(offer, 'cached-detail', offer.id));
    store.dispatch(fetchNearby.pending('cached-nearby', offer.id));
    store.dispatch(fetchNearby.fulfilled([], 'cached-nearby', offer.id));
    store.dispatch(fetchReviews.pending('cached-reviews', offer.id));
    store.dispatch(fetchReviews.fulfilled(reviews, 'cached-reviews', offer.id));
    mock.onGet().reply(() => new Promise(() => { /* Следующий запуск ещё загружается. */ }));
    const commits: {content: boolean; form: boolean; loader: boolean}[] = [];
    render(
      <Profiler
        id="offer-first-commit"
        onRender={() => {
          commits.push({
            content: document.querySelector('.offer__title') !== null,
            form: document.querySelector('.review-form') !== null,
            loader: document.querySelector('.loader') !== null,
          });
        }}
      >
        <App router={router} store={store} />
      </Profiler>,
    );
    expect(commits[0]).toEqual({content: false, form: false, loader: true});
  });

});
