import {type ReactNode} from 'react';
import {act, renderHook} from '@testing-library/react';
import {Provider} from 'react-redux';
import MockAdapter from 'axios-mock-adapter';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {AuthStatus, RETRY_DELAY_MS} from '../../const';
import {fullOffers} from '../../mocks/offer';
import {reviews} from '../../mocks/reviews';
import {authInfo} from '../../mocks/user';
import {createAPI, setApiSessionToken} from '../../services/api';
import {dropToken, getToken, saveToken} from '../../services/token';
import {createStore} from '../../store/store';
import {fetchNearby, fetchOffer} from '../../store/offer/thunks';
import {fetchReviews} from '../../store/reviews/thunks';
import {checkAuth} from '../../store/user/thunks';
import {useOfferLoader} from './use-offer-loader';

const [offer, nearbyOffer] = fullOffers;

async function flush() {
  await act(async () => {
    for (let index = 0; index < 30; index++) {
      await Promise.resolve();
    }
  });
}

function setup() {
  const api = createAPI();
  const mock = new MockAdapter(api);
  const store = createStore(api);
  function Wrapper({children}: {children: ReactNode}) {
    return <Provider store={store}>{children}</Provider>;
  }
  function success() {
    mock.onGet(`/offers/${offer.id}`).reply(200, offer);
    mock.onGet(`/offers/${offer.id}/nearby`).reply(200, [nearbyOffer]);
    mock.onGet(`/comments/${offer.id}`).reply(200, reviews);
  }
  const start = () => renderHook(() => useOfferLoader(offer.id), {wrapper: Wrapper});
  return {api, mock, store, start, success};
}

function deferRequests(mock: MockAdapter) {
  const finish: ((response: [number]) => void)[] = [];
  const paths = [`/offers/${offer.id}`, `/offers/${offer.id}/nearby`, `/comments/${offer.id}`];
  for (const path of paths) {
    mock.onGet(path).replyOnce(() => new Promise((resolve) => {
      finish.push(resolve);
    }));
  }
  return finish;
}

describe('useOfferLoader request and session races', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    dropToken();
    vi.useRealTimers();
  });

  it('manual retry aborts every pending request and ignores its late failures', async () => {
    const {mock, store, start, success} = setup();
    const finish = deferRequests(mock);
    success();
    const {result} = start();
    await flush();
    expect(finish).toHaveLength(3);
    const oldRequests = mock.history.get.slice();
    expect(oldRequests.every(({signal}) => signal?.aborted === false)).toBe(true);
    act(() => {
      result.current.retry();
    });
    expect(oldRequests.every(({signal}) => signal?.aborted === true)).toBe(true);
    await flush();
    expect(mock.history.get).toHaveLength(6);
    expect(result.current).toMatchObject({status: 'success', offer, nearby: [nearbyOffer], reviews, error: null});
    act(() => {
      for (const resolve of finish) {
        resolve([503]);
      }
    });
    await flush();
    await act(() => vi.advanceTimersByTimeAsync(RETRY_DELAY_MS * 2));
    expect(mock.history.get).toHaveLength(6);
    expect(result.current).toMatchObject({status: 'success', offer, nearby: [nearbyOffer], reviews, error: null});
    expect(store.getState().notifications).toEqual([]);
  });

  it.each(['detail', 'nearby', 'reviews'])('ends the authenticated session after a current %s 401 without retrying', async (part) => {
    const {api, mock, store, start, success} = setup();
    const {token, ...profile} = authInfo;
    saveToken(token);
    setApiSessionToken(api, token);
    store.dispatch(checkAuth.pending('authenticated-session', undefined));
    store.dispatch(checkAuth.fulfilled(profile, 'authenticated-session', undefined));
    expect(store.getState().user.authStatus).toBe(AuthStatus.Auth);
    const path = part === 'reviews' ? `/comments/${offer.id}` : `/offers/${offer.id}${part === 'nearby' ? '/nearby' : ''}`;
    success();
    mock.onGet(path).reply(401);
    const {result} = start();
    await flush();
    expect(result.current).toMatchObject({status: 'error', offer: null, nearby: [], reviews: [], error: {kind: 'unauthorized'}});
    expect(store.getState().user).toMatchObject({authStatus: AuthStatus.NoAuth, profile: null});
    expect(getToken()).toBeNull();
    expect(mock.history.get.every(({headers}) => headers?.['X-Token'] === token)).toBe(true);
    await act(() => vi.advanceTimersByTimeAsync(RETRY_DELAY_MS * 2));
    expect(mock.history.get).toHaveLength(3);
    expect(store.getState().notifications).toEqual([]);
  });

  it('ignores obsolete fulfilled and rejected actions for all three requests after manual retry succeeds', async () => {
    const {mock, store, start, success} = setup();
    const finish = deferRequests(mock);
    success();
    const {result} = start();
    await flush();
    const oldDetail = store.getState().offer.requestId ?? '';
    const oldNearby = store.getState().offer.nearbyRequestId ?? '';
    const oldReviews = store.getState().reviews.requestId ?? '';
    expect([oldDetail, oldNearby, oldReviews].every(Boolean)).toBe(true);
    act(() => {
      result.current.retry();
    });
    await flush();
    expect(result.current.status).toBe('success');
    const currentOffer = result.current.offer;
    const currentNearby = result.current.nearby;
    const currentReviews = result.current.reviews;
    act(() => {
      store.dispatch(fetchOffer.fulfilled({...offer, title: 'Obsolete detail'}, oldDetail, offer.id));
      store.dispatch(fetchNearby.fulfilled([], oldNearby, offer.id));
      store.dispatch(fetchReviews.fulfilled([], oldReviews, offer.id));
      store.dispatch(fetchOffer.rejected(null, oldDetail, offer.id, {kind: 'not-found', message: 'Obsolete 404'}));
      store.dispatch(fetchNearby.rejected(null, oldNearby, offer.id, {kind: 'server', message: 'Obsolete 503'}));
      store.dispatch(fetchReviews.rejected(null, oldReviews, offer.id, {kind: 'unauthorized', message: 'Obsolete 401'}));
    });
    act(() => {
      for (const resolve of finish) {
        resolve([503]);
      }
    });
    await flush();
    await act(() => vi.advanceTimersByTimeAsync(RETRY_DELAY_MS * 2));
    expect(result.current.status).toBe('success');
    expect(result.current.error).toBeNull();
    expect(result.current.offer).toBe(currentOffer);
    expect(result.current.nearby).toBe(currentNearby);
    expect(result.current.reviews).toBe(currentReviews);
    expect(mock.history.get).toHaveLength(6);
    expect(store.getState().notifications).toEqual([]);
  });
});
