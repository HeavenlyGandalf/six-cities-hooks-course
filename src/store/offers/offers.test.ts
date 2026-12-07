import MockAdapter from 'axios-mock-adapter';
import {APIRoute, RequestStatus} from '../../const';
import {createAPI} from '../../services/api';
import {fetchOffers} from './api-actions';
import {selectOffersStatus, selectOffersError} from './selectors';
import {describe, expect, it} from 'vitest';
import {offers} from '../../mocks/offers';
import {createStore} from '../store';
import {fillOffers} from './offers';
import {changeCity} from '../city/city';
import {selectOffers} from './selectors';
import {selectCity} from '../city/selectors';

describe('offers store', () => {
  it('starts in Paris with an empty list and ignores unknown actions', () => {
    const store = createStore();
    const initialState = store.getState();
    store.dispatch({type: 'unknown'});
    expect(store.getState()).toBe(initialState);
    expect(selectCity(initialState)).toBe('Paris');
    expect(selectOffers(initialState)).toEqual([]);
  });

  it('replaces offers, changes city and keeps stores independent', () => {
    const store = createStore();
    const otherStore = createStore();
    store.dispatch(fillOffers(offers));
    expect(selectOffers(store.getState())).toEqual(offers);
    store.dispatch(changeCity('Amsterdam'));
    expect(selectCity(store.getState())).toBe('Amsterdam');
    store.dispatch(fillOffers(offers.slice(0, 1)));
    expect(selectOffers(store.getState())).toEqual(offers.slice(0, 1));
    expect(selectOffers(otherStore.getState())).toEqual([]);
    expect(selectCity(otherStore.getState())).toBe('Paris');
  });
});

describe('offers requests', () => {
  it('loads server offers without changing the selected city', async () => {
    const api = createAPI();
    const mock = new MockAdapter(api);
    mock.onGet(APIRoute.Offers).reply(200, offers);
    const store = createStore(api);
    store.dispatch(changeCity('Amsterdam'));
    const promise = store.dispatch(fetchOffers());
    expect(selectOffersStatus(store.getState())).toBe(RequestStatus.Loading);
    await promise;
    expect(selectOffers(store.getState())).toEqual(offers);
    expect(selectCity(store.getState())).toBe('Amsterdam');
    expect(selectOffersStatus(store.getState())).toBe(RequestStatus.Success);
    expect(mock.history.get).toHaveLength(1);
    mock.restore();
  });

  it('accepts an empty response as success and exposes serializable failures', async () => {
    const api = createAPI();
    const mock = new MockAdapter(api);
    const store = createStore(api);
    mock.onGet(APIRoute.Offers).replyOnce(200, []);
    mock.onGet(APIRoute.Offers).reply(503);
    await store.dispatch(fetchOffers());
    expect(selectOffersStatus(store.getState())).toBe(RequestStatus.Success);
    expect(selectOffers(store.getState())).toEqual([]);
    await store.dispatch(fetchOffers());
    expect(selectOffersStatus(store.getState())).toBe(RequestStatus.Error);
    expect(selectOffersError(store.getState())).toMatchObject({kind: 'server', status: 503});
    mock.restore();
  });

  it.each(['fulfilled', 'rejected'] as const)('ignores a stale %s result', (result) => {
    const store = createStore();
    store.dispatch(fetchOffers.pending('first', undefined));
    store.dispatch(fetchOffers.pending('second', undefined));
    store.dispatch(fetchOffers.fulfilled(offers, 'second', undefined));
    const current = store.getState();
    if (result === 'fulfilled') {
      store.dispatch(fetchOffers.fulfilled([], 'first', undefined));
    } else {
      store.dispatch(fetchOffers.rejected(new Error('stale'), 'first', undefined));
    }
    expect(store.getState()).toBe(current);
  });

  it('passes the abort signal to axios and does not show an error on cancellation', async () => {
    const api = createAPI();
    const mock = new MockAdapter(api);
    let signal: unknown;
    mock.onGet(APIRoute.Offers).reply((config) => {
      signal = config.signal;
      return new Promise(() => {
        // Remain pending until the thunk is aborted.
      });
    });
    const store = createStore(api);
    const promise = store.dispatch(fetchOffers());
    promise.abort();
    await promise;
    expect(signal).toMatchObject({aborted: true});
    expect(selectOffersError(store.getState())).toBeNull();
    expect(selectOffersStatus(store.getState())).toBe(RequestStatus.Idle);
    mock.restore();
  });
  it('clears a previous failure while retrying and replaces cached offers with fresh data', async () => {
    const api = createAPI();
    const mock = new MockAdapter(api);
    const store = createStore(api);
    store.dispatch(fillOffers(offers));
    mock.onGet(APIRoute.Offers).replyOnce(503);
    await store.dispatch(fetchOffers());
    expect(selectOffersError(store.getState())).toMatchObject({kind: 'server', status: 503});
    expect(selectOffers(store.getState())).toEqual(offers);
    const fresh = [{...offers[0], title: 'Fresh response'}];
    mock.onGet(APIRoute.Offers).reply(200, fresh);
    const retry = store.dispatch(fetchOffers());
    expect(selectOffersStatus(store.getState())).toBe(RequestStatus.Loading);
    expect(selectOffersError(store.getState())).toBeNull();
    expect(store.getState().offers.requestId).toBe(retry.requestId);
    expect(selectOffers(store.getState())).toEqual(offers);
    await retry;
    expect(selectOffersStatus(store.getState())).toBe(RequestStatus.Success);
    expect(selectOffersError(store.getState())).toBeNull();
    expect(selectOffers(store.getState())).toEqual(fresh);
    expect(store.getState().offers.requestId).toBeNull();
    mock.restore();
  });
});
