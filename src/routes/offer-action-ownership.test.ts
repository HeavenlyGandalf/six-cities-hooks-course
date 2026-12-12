import {describe, expect, it, vi} from 'vitest';
import {RouterContextProvider} from 'react-router';
import MockAdapter from 'axios-mock-adapter';
import {createAPI} from '../services/api';
import {createStore} from '../store/store';
import {checkAuth} from '../store/user/thunks';
import {sessionEnded} from '../store/user/session';
import {authInfo} from '../mocks/user';
import {fullOffers} from '../mocks/offer';
import {createOfferAction} from './offer-route';

function setup() {
  const api = createAPI();
  const mock = new MockAdapter(api);
  const store = createStore(api);
  const authenticate = (id: string) => {
    store.dispatch(checkAuth.pending(id, undefined));
    store.dispatch(checkAuth.fulfilled(authInfo, id, undefined));
  };
  authenticate('original');
  return {mock, store, authenticate};
}
function args(request: Request) {
  return {request, params: {}, url: new URL(request.url), pattern: '/mutations', context: new RouterContextProvider()};
}

describe('mutation ownership and malformed requests', () => {
  it('does not send an old submission in a new session while the body is being read', async () => {
    const {store, mock, authenticate} = setup();
    const request = new Request('http://localhost/mutations', {method: 'POST'});
    let finish: ((data: FormData) => void) | undefined;
    vi.spyOn(request, 'formData').mockImplementation(() => new Promise((resolve) => {
      finish = resolve;
    }));
    const pending = createOfferAction(store)(args(request));
    store.dispatch(sessionEnded());
    authenticate('replacement');
    const data = new FormData();
    data.set('intent', 'review');
    data.set('offerId', fullOffers[0].id);
    data.set('rating', '5');
    data.set('text', 'a'.repeat(60));
    finish?.(data);
    await expect(pending).resolves.toMatchObject({ok: false});
    expect(mock.history.post).toHaveLength(0);
  });

  it.each(['review', 'favorite'])('does not report an old successful %s POST as success to a replacement session', async (intent) => {
    const {store, mock, authenticate} = setup();
    let finish: ((response: [number, object]) => void) | undefined;
    mock.onPost().reply(() => new Promise((resolve) => {
      finish = resolve;
    }));
    const data = new FormData();
    data.set('intent', intent);
    data.set('isFavorite', 'false');
    data.set('offerId', fullOffers[0].id);
    data.set('rating', '5');
    data.set('text', 'a'.repeat(60));
    const request = new Request('http://localhost/mutations', {method: 'POST', body: data});
    const pending = createOfferAction(store)(args(request));
    await vi.waitFor(() => {
      expect(mock.history.post).toHaveLength(1);
    });
    store.dispatch(sessionEnded());
    authenticate('replacement');
    finish?.([201, {}]);
    await expect(pending).resolves.toMatchObject({ok: false});
  });

  it.each([
    ['missing offer', 'offerId', null],
    ['missing text', 'text', null],
    ['missing rating', 'rating', null],
    ['file offer', 'offerId', new File(['x'], 'offer.txt')],
    ['file text', 'text', new File(['x'], 'review.txt')],
    ['file rating', 'rating', new File(['5'], 'rating.txt')],
    ['fractional rating', 'rating', '4.5'],
    ['unsupported intent', 'intent', 'delete'],
  ])('rejects %s without POST', async (_label, field, value) => {
    const {store, mock} = setup();
    const data = new FormData();
    data.set('intent', 'review');
    data.set('offerId', fullOffers[0].id);
    data.set('rating', '5');
    data.set('text', 'a'.repeat(60));
    if (value === null) {
      data.delete(field);
    } else {
      data.set(field, value);
    }
    const request = new Request('http://localhost/mutations', {method: 'POST', body: data});
    await expect(createOfferAction(store)(args(request))).resolves.toMatchObject({ok: false});
    expect(mock.history.post).toHaveLength(0);
  });

  it('returns action error data for an unreadable form instead of a developer boundary', async () => {
    const {store, mock} = setup();
    const request = new Request('http://localhost/mutations', {method: 'POST', body: '{invalid', headers: {'Content-Type': 'application/json'}});
    await expect(createOfferAction(store)(args(request))).resolves.toMatchObject({ok: false});
    expect(mock.history.post).toHaveLength(0);
  });
});
