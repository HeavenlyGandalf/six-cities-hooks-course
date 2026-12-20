import {act, render, screen, waitFor} from '@testing-library/react';
import {createMemoryRouter, RouterContextProvider} from 'react-router';
import {afterEach, describe, expect, it, vi} from 'vitest';
import MockAdapter from 'axios-mock-adapter';
import App from '../components/app/app';
import {createAppRoutes} from '../components/app/router';
import {createOfferLoader} from './offer-route';
import {createAPI} from '../services/api';
import {createStore} from '../store/store';
import {sessionEnded} from '../store/user/session';
import {fullOffers} from '../mocks/offer';
import {RETRY_DELAY_MS} from '../const';
import {RETRIES} from '../course-parameters';

const [offer] = fullOffers;
function setup() {
  const api = createAPI();
  const mock = new MockAdapter(api);
  const store = createStore(api);
  store.dispatch(sessionEnded());
  mock.onGet(`/offers/${offer.id}/nearby`).reply(200, []);
  mock.onGet(`/comments/${offer.id}`).reply(200, []);
  const detailCount = () => mock.history.get.filter(({url}) => url === `/offers/${offer.id}`).length;
  const start = () => {
    const router = createMemoryRouter(createAppRoutes(store), {initialEntries: [`/offer/${offer.id}`]});
    render(<App router={router} store={store} />);
    return router;
  };
  return {mock, store, detailCount, start};
}
function args(signal: AbortSignal) {
  return {request: new Request(`http://localhost/offer/${offer.id}`, {signal}), params: {id: offer.id}, url: new URL('http://localhost'), pattern: '/offer/:id', context: new RouterContextProvider()};
}
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('route retry policy', () => {
  it.each([500, 400])('uses the variant budget only for retryable status %s', async (status) => {
    vi.useFakeTimers();
    const {mock, store, detailCount} = setup();
    mock.onGet(`/offers/${offer.id}`).reply(status);
    const result = createOfferLoader(store)(args(new AbortController().signal));
    const rejected = expect(result).rejects.toMatchObject({status: 503});
    await vi.advanceTimersByTimeAsync(0);
    expect(detailCount()).toBe(1);
    await vi.advanceTimersByTimeAsync(RETRY_DELAY_MS - 1);
    expect(detailCount()).toBe(1);
    await vi.runAllTimersAsync();
    await rejected;
    expect(detailCount()).toBe(status === 500 ? RETRIES + 1 : 1);
  });

  it('cancels the retry delay without starting another batch', async () => {
    vi.useFakeTimers();
    const {mock, store, detailCount} = setup();
    mock.onGet(`/offers/${offer.id}`).reply(500);
    const controller = new AbortController();
    const result = createOfferLoader(store)(args(controller.signal));
    const rejected = expect(result).rejects.toMatchObject({name: 'AbortError'});
    await vi.advanceTimersByTimeAsync(0);
    expect(detailCount()).toBe(1);
    controller.abort();
    await rejected;
    await vi.runAllTimersAsync();
    expect(detailCount()).toBe(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('production route reconnect recovery', () => {
  it('recovers an offline error through errorElement when online returns, without retry click', async () => {
    let online = false;
    vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => online);
    const {mock, start, detailCount} = setup();
    mock.onGet(`/offers/${offer.id}`).reply(500);
    start();
    await screen.findByText('Server is unavailable', {}, {timeout: 3000});
    expect(detailCount()).toBe(RETRIES + 1);
    mock.onGet(`/offers/${offer.id}`).reply(200, offer);
    await act(async () => {
      online = true;
      window.dispatchEvent(new Event('online'));
      await Promise.resolve();
    });
    expect(await screen.findByRole('heading', {name: offer.title})).toBeInTheDocument();
    expect(detailCount()).toBe(RETRIES + 2);
  });

  it.each(['pending', 'delay'])('retains reconnect during %s until exhausted attempts settle', async (phase) => {
    let online = false;
    vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => online);
    const {mock, start, detailCount} = setup();
    let finish: ((response: [number, object]) => void) | undefined;
    mock.onGet(`/offers/${offer.id}`).replyOnce(() => new Promise((resolve) => {
      finish = resolve;
    }));
    for (let attempt = 0; attempt < RETRIES; attempt += 1) {
      mock.onGet(`/offers/${offer.id}`).replyOnce(500);
    }
    mock.onGet(`/offers/${offer.id}`).reply(200, offer);
    start();
    await waitFor(() => {
      expect(detailCount()).toBe(1);
    });
    expect(screen.getByText('Loading…').closest('[role="status"]')).toHaveClass('loader');
    if (phase === 'delay') {
      await act(async () => {
        finish?.([500, {}]);
        await Promise.resolve();
      });
    }
    await act(async () => {
      online = true;
      window.dispatchEvent(new Event('online'));
      if (phase === 'pending') {
        finish?.([500, {}]);
      }
      await Promise.resolve();
    });
    expect(await screen.findByRole('heading', {name: offer.title}, {timeout: 3000})).toBeInTheDocument();
    expect(detailCount()).toBe(RETRIES + 2);
    expect(screen.queryByText('Server is unavailable')).not.toBeInTheDocument();
  });
});

it('does not retry a pending HTTP 400 after reconnect', async () => {
  let online = false;
  vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => online);
  const {mock, store, detailCount} = setup();
  let finish!: (response: [number]) => void;
  mock.onGet(`/offers/${offer.id}`).replyOnce(() => new Promise((resolve) => {
    finish = resolve;
  }));
  mock.onGet(`/offers/${offer.id}`).reply(400);
  const result = createOfferLoader(store)(args(new AbortController().signal));
  const rejected = expect(result).rejects.toMatchObject({status: 503});
  online = true;
  window.dispatchEvent(new Event('online'));
  finish([400]);
  await rejected;
  expect(detailCount()).toBe(1);
});

it('does not revalidate a settled HTTP 400 on reconnect in the production error screen', async () => {
  let online = false;
  vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => online);
  const {mock, start, detailCount} = setup();
  mock.onGet(`/offers/${offer.id}`).reply(400);
  const router = start();
  await screen.findByText('Server is unavailable');
  await act(async () => {
    online = true;
    window.dispatchEvent(new Event('online'));
    await Promise.resolve();
  });
  expect(detailCount()).toBe(1);
  expect(router.state.revalidation).toBe('idle');
});
