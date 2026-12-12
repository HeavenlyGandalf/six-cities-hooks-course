import {describe, expect, it} from 'vitest';
import {RouterContextProvider} from 'react-router';
import MockAdapter from 'axios-mock-adapter';
import {createAPI} from '../services/api';
import {createStore} from '../store/store';
import {createOfferAction, createOfferLoader} from './offer-route';
import {fullOffers} from '../mocks/offer';
import {authInfo} from '../mocks/user';
import {checkAuth} from '../store/user/thunks';

const [offer] = fullOffers;
function setup() {
  const api = createAPI();
  const mock = new MockAdapter(api);
  const store = createStore(api);
  return {mock, store};
}
function loaderArgs(signal = new AbortController().signal) {
  return {request: new Request(`http://localhost/offer/${offer.id}`, {signal}), params: {id: offer.id}, context: new RouterContextProvider(), url: new URL('http://localhost'), pattern: '/offer/:id'};
}
function actionArgs(values: Record<string, string>) {
  const data = new FormData();
  Object.entries(values).forEach(([key, value]) => {
    data.set(key, value);
  });
  return {request: new Request('http://localhost/mutations', {method: 'POST', body: data}), params: {}, context: new RouterContextProvider(), url: new URL('http://localhost'), pattern: '/offer/:id'};
}

describe('offer route loader', () => {
  it('loads exactly one batch into Redux and returns no duplicate server data', async () => {
    const {mock, store} = setup();
    mock.onGet(`/offers/${offer.id}`).reply(200, offer);
    mock.onGet(`/offers/${offer.id}/nearby`).reply(200, []);
    mock.onGet(`/comments/${offer.id}`).reply(200, []);
    await expect(createOfferLoader(store)(loaderArgs())).resolves.toBeNull();
    expect(mock.history.get).toHaveLength(3);
    expect(store.getState().offer.data).toEqual(offer);
    expect(store.getState().reviews.offerId).toBe(offer.id);
  });

  it('prioritizes detail 404 and aborts hanging auxiliary requests', async () => {
    const {mock, store} = setup();
    mock.onGet(`/offers/${offer.id}`).reply(404);
    mock.onGet(`/offers/${offer.id}/nearby`).reply(() => new Promise(() => { /* Deliberately pending until route cancellation. */ }));
    mock.onGet(`/comments/${offer.id}`).reply(() => new Promise(() => { /* Deliberately pending until route cancellation. */ }));
    await expect(createOfferLoader(store)(loaderArgs())).rejects.toMatchObject({status: 404});
    expect(mock.history.get.every((request) => request.signal?.aborted)).toBe(true);
  });

  it('propagates navigation cancellation to every child without notifications', async () => {
    const {mock, store} = setup();
    mock.onGet().reply(() => new Promise(() => { /* Deliberately pending until route cancellation. */ }));
    const controller = new AbortController();
    const result = createOfferLoader(store)(loaderArgs(controller.signal));
    controller.abort();
    await expect(result).rejects.toMatchObject({name: 'AbortError'});
    expect(mock.history.get.every((request) => request.signal?.aborted)).toBe(true);
    expect(store.getState().notifications).toHaveLength(0);
  });
});

describe('offer route action', () => {
  it('rejects guest and malformed submissions without POST', async () => {
    const {mock, store} = setup();
    const action = createOfferAction(store);
    expect(await action(actionArgs({intent: 'review', offerId: offer.id, rating: '5', text: 'a'.repeat(60)}))).toMatchObject({ok: false});
    store.dispatch(checkAuth.pending('session', undefined));
    store.dispatch(checkAuth.fulfilled(authInfo, 'session', undefined));
    expect(await action(actionArgs({intent: 'review', offerId: offer.id, rating: '0', text: 'a'.repeat(60)}))).toMatchObject({ok: false});
    expect(await action(actionArgs({intent: 'favorite', offerId: offer.id, isFavorite: 'invalid'}))).toMatchObject({ok: false});
    expect(mock.history.post).toHaveLength(0);
  });

  it('posts the validated review exactly once and reports failure as action data', async () => {
    const {mock, store} = setup();
    store.dispatch(checkAuth.pending('session', undefined));
    store.dispatch(checkAuth.fulfilled(authInfo, 'session', undefined));
    mock.onPost(`/comments/${offer.id}`).reply(500);
    const result = await createOfferAction(store)(actionArgs({intent: 'review', offerId: offer.id, rating: '5', text: 'a'.repeat(60)}));
    expect(result.ok).toBe(false);
    expect(mock.history.post).toHaveLength(1);
    expect(mock.history.get).toHaveLength(0);
  });
});
