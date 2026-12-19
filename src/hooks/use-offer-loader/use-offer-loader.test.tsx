import {RETRIES} from '../../course-parameters';
import {type ReactNode} from 'react';
import {act, renderHook} from '@testing-library/react';
import {Provider} from 'react-redux';
import {MemoryRouter} from 'react-router';
import MockAdapter from 'axios-mock-adapter';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {createAPI} from '../../services/api';
import {createStore} from '../../store/store';
import {fullOffers} from '../../mocks/offer';
import {reviews} from '../../mocks/reviews';
import {RETRY_DELAY_MS} from '../../const';
import {fetchOffer} from '../../store/offer/thunks';
import {postReview} from '../../store/reviews/thunks';
import {useOfferLoader} from './use-offer-loader';

const [offer, other] = fullOffers;
async function flush() {
  await act(async () => {
    // Flush axios interceptors, thunk completion and Promise.all without moving timers.
    for (let index = 0; index < 30; index++) {
      await Promise.resolve();
    }
  });
}
function setup(id: string | undefined = offer.id, strict = false) {
  const api = createAPI();
  const mock = new MockAdapter(api);
  const store = createStore(api);
  function Wrapper({children}: {children: ReactNode}) {
    const tree = <Provider store={store}><MemoryRouter>{children}</MemoryRouter></Provider>;
    return tree;
  }
  const start = () => renderHook<ReturnType<typeof useOfferLoader>, {offerId: string | undefined}>(({offerId}) => useOfferLoader(offerId), {wrapper: Wrapper, reactStrictMode: strict, initialProps: {offerId: id}});
  function success() {
    mock.onGet(`/offers/${offer.id}`).reply(200, offer);
    mock.onGet(`/offers/${offer.id}/nearby`).reply(200, [other]);
    mock.onGet(`/comments/${offer.id}`).reply(200, reviews);
  }
  return {mock, store, start, success};
}

describe('useOfferLoader', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('returns idle and empty data without an id', async () => {
    const {mock, start} = setup('');
    const {result, rerender} = start();
    await flush();
    rerender({offerId: undefined});
    expect(result.current).toMatchObject({status: 'idle', offer: null, nearby: [], reviews: [], error: null});
    expect(mock.history.get).toHaveLength(0);
  });

  it('returns Redux data after all three GETs and reflects a posted review', async () => {
    const {mock, store, start, success} = setup();
    success();
    const {result} = start();
    expect(result.current).toMatchObject({status: 'loading', offer: null, nearby: [], reviews: []});
    await flush();
    expect(result.current).toMatchObject({status: 'success', offer, nearby: [other], reviews, error: null});
    expect(result.current.offer).toBe(store.getState().offer.data);
    expect(result.current.nearby).toBe(store.getState().offer.nearby);
    expect(result.current.reviews).toBe(store.getState().reviews.data);
    act(() => {
      store.dispatch(postReview.pending('post', {offerId: offer.id, comment: 'review', rating: 5}));
      store.dispatch(postReview.fulfilled({...reviews[0], id: 'new-review'}, 'post', {offerId: offer.id, comment: 'review', rating: 5}));
    });
    expect(result.current.reviews.some(({id}) => id === 'new-review')).toBe(true);
    expect(mock.history.get).toHaveLength(3);
  });

  it('invalidates completed A across A → empty id → A before effects', async () => {
    const {store, success} = setup();
    success();
    const renders: string[] = [];
    function Wrapper({children}: {children: ReactNode}) {
      return <Provider store={store}><MemoryRouter>{children}</MemoryRouter></Provider>;
    }
    const {rerender} = renderHook(({id}: {id: string | undefined}) => {
      const value = useOfferLoader(id);
      renders.push(value.status);
      return value;
    }, {wrapper: Wrapper, initialProps: {id: offer.id}});
    await flush();
    expect(renders.at(-1)).toBe('success');
    rerender({id: ''});
    expect(renders.at(-1)).toBe('idle');
    renders.length = 0;
    rerender({id: offer.id});
    expect(renders[0]).toBe('loading');
  });

  it.each(['detail', 'nearby', 'reviews'])('retries a %s network failure once at exactly 1000ms', async (part) => {
    const {mock, start, success} = setup();
    const path = part === 'reviews' ? `/comments/${offer.id}` : `/offers/${offer.id}${part === 'nearby' ? '/nearby' : ''}`;
    mock.onGet(path).networkErrorOnce();
    success();
    const {result} = start();
    await flush();
    expect(result.current.status).toBe('loading');
    await act(() => vi.advanceTimersByTimeAsync(RETRY_DELAY_MS - 1));
    expect(mock.history.get).toHaveLength(3);
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(mock.history.get).toHaveLength(6);
    expect(result.current.status).toBe('success');
  });

  it('stops after the automatic retry budget and manual retry gets an independent budget', async () => {
    const requestsPerLoad = 3;
    const requestsPerRun = requestsPerLoad * (RETRIES + 1);
    const {mock, start} = setup();
    mock.onGet().reply(503);
    const {result} = start();
    await flush();
    await act(() => vi.advanceTimersByTimeAsync(RETRY_DELAY_MS * RETRIES));
    expect(result.current).toMatchObject({status: 'error', error: {kind: 'server'}});
    expect(mock.history.get).toHaveLength(requestsPerRun);
    await act(() => vi.advanceTimersByTimeAsync(RETRY_DELAY_MS * 10));
    expect(mock.history.get).toHaveLength(requestsPerRun);
    act(() => {
      result.current.retry();
    });
    await flush();
    expect(result.current.status).toBe('loading');
    expect(mock.history.get).toHaveLength(requestsPerRun + requestsPerLoad);
    await act(() => vi.advanceTimersByTimeAsync(RETRY_DELAY_MS * RETRIES));
    expect(result.current.status).toBe('error');
    expect(mock.history.get).toHaveLength(requestsPerRun * 2);
  });

  it.each([400, 401, 404, 418])('does not automatically retry auxiliary HTTP %s mixed with a network error', async (status) => {
    const {mock, start} = setup();
    mock.onGet(`/offers/${offer.id}`).networkError();
    mock.onGet(`/offers/${offer.id}/nearby`).reply(status);
    mock.onGet(`/comments/${offer.id}`).reply(200, []);
    const {result} = start();
    await flush();
    expect(result.current.status).toBe('error');
    await act(() => vi.advanceTimersByTimeAsync(RETRY_DELAY_MS * 2));
    expect(mock.history.get).toHaveLength(3);
  });

  it('does not let a later network failure hide an earlier validation failure', async () => {
    const {mock, start} = setup();
    let failNearby: ((response: [number]) => void) | undefined;
    mock.onGet(`/offers/${offer.id}`).reply(400);
    mock.onGet(`/offers/${offer.id}/nearby`).reply(() => new Promise((resolve) => {
      failNearby = resolve;
    }));
    mock.onGet(`/comments/${offer.id}`).reply(200, []);
    const {result} = start();
    await flush();
    expect(result.current.status).toBe('loading');
    act(() => {
      failNearby?.([503]);
    });
    await flush();
    expect(result.current).toMatchObject({status: 'error', error: {kind: 'validation'}});
    await act(() => vi.advanceTimersByTimeAsync(RETRY_DELAY_MS * 2));
    expect(mock.history.get).toHaveLength(3);
  });

  it('waits for detail and gives its 404 priority over every auxiliary failure', async () => {
    const {mock, start} = setup();
    let finish: ((response: [number]) => void) | undefined;
    mock.onGet(`/offers/${offer.id}`).reply(() => new Promise((resolve) => {
      finish = resolve;
    }));
    mock.onGet(`/offers/${offer.id}/nearby`).reply(401);
    mock.onGet(`/comments/${offer.id}`).networkError();
    const {result} = start();
    await flush();
    expect(result.current.status).toBe('loading');
    act(() => {
      finish?.([404]);
    });
    await flush();
    expect(result.current).toMatchObject({status: 'not-found', error: {kind: 'not-found'}});
    await act(() => vi.advanceTimersByTimeAsync(RETRY_DELAY_MS * 2));
    expect(mock.history.get).toHaveLength(3);
  });

  it('shows detail 404 without waiting for pending auxiliaries', async () => {
    const {mock, start} = setup();
    mock.onGet(`/offers/${offer.id}`).reply(404);
    mock.onGet().reply(() => new Promise(() => { /* pending auxiliaries */ }));
    const {result} = start();
    await flush();
    expect(result.current.status).toBe('not-found');
  });

  it('cancels the old timer when manually retried during the delay', async () => {
    const {mock, start} = setup();
    mock.onGet().reply(503);
    const {result} = start();
    await flush();
    await act(() => vi.advanceTimersByTimeAsync(600));
    act(() => {
      result.current.retry();
    });
    await flush();
    await act(() => vi.advanceTimersByTimeAsync(400));
    expect(mock.history.get).toHaveLength(6);
    await act(() => vi.advanceTimersByTimeAsync(600));
    expect(mock.history.get).toHaveLength(9);
    expect(result.current.status).toBe('loading');
    await act(() => vi.advanceTimersByTimeAsync(RETRY_DELAY_MS));
    expect(mock.history.get).toHaveLength(12);
    expect(result.current.status).toBe('error');
  });

  it('clears the timer on unmount and on id change', async () => {
    const {mock, start} = setup();
    mock.onGet().reply(503);
    const {rerender, unmount} = start();
    await flush();
    await act(() => vi.advanceTimersByTimeAsync(600));
    rerender({offerId: other.id});
    await flush();
    await act(() => vi.advanceTimersByTimeAsync(400));
    expect(mock.history.get).toHaveLength(6);
    unmount();
    await act(() => vi.advanceTimersByTimeAsync(RETRY_DELAY_MS));
    expect(mock.history.get).toHaveLength(6);
  });

  it('aborts real axios signals and ignores late failures after unmount', async () => {
    const {mock, store, start} = setup();
    const finish: ((response: [number]) => void)[] = [];
    mock.onGet().reply(() => new Promise((resolve) => {
      finish.push(resolve);
    }));
    const {unmount} = start();
    await flush();
    expect(mock.history.get).toHaveLength(3);
    expect(mock.history.get.every(({signal}) => signal?.aborted === false)).toBe(true);
    unmount();
    expect(mock.history.get.every(({signal}) => signal?.aborted === true)).toBe(true);
    act(() => {
      for (const resolve of finish) {
        resolve([503]);
      }
    });
    await flush();
    await act(() => vi.advanceTimersByTimeAsync(RETRY_DELAY_MS * 2));
    expect(mock.history.get).toHaveLength(3);
    expect(store.getState().notifications).toEqual([]);
  });

  it('StrictMode cancels its probe run and only the surviving run succeeds', async () => {
    const {mock, start, success} = setup(offer.id, true);
    success();
    const {result} = start();
    await flush();
    expect(result.current.status).toBe('success');
    expect(mock.history.get).toHaveLength(6);
    expect(mock.history.get.slice(0, 3).every(({signal}) => signal?.aborted === true)).toBe(true);
    expect(mock.history.get.slice(3).every(({signal}) => signal?.aborted === false)).toBe(true);
  });

  it('ignores late responses and obsolete requestIds after A→B→A', async () => {
    const {mock, store, start, success} = setup();
    let finish: ((response: [number, typeof offer]) => void) | undefined;
    mock.onGet(`/offers/${offer.id}`).replyOnce(() => new Promise((resolve) => {
      finish = resolve;
    }));
    success();
    mock.onGet(`/offers/${other.id}`).reply(200, other);
    mock.onGet(`/offers/${other.id}/nearby`).reply(200, []);
    mock.onGet(`/comments/${other.id}`).reply(200, []);
    const {result, rerender} = start();
    await flush();
    const oldRequest = store.getState().offer.requestId ?? '';
    rerender({offerId: other.id});
    await flush();
    expect(result.current.offer?.id).toBe(other.id);
    rerender({offerId: offer.id});
    expect(result.current.status).toBe('loading');
    await flush();
    expect(result.current.offer?.id).toBe(offer.id);
    act(() => {
      finish?.([200, {...offer, title: 'obsolete'}]);
    });
    act(() => {
      store.dispatch(fetchOffer.fulfilled({...offer, title: 'obsolete'}, oldRequest, offer.id));
    });
    expect(result.current.offer?.title).toBe(offer.title);
  });
});
