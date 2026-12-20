import {type ReactNode} from 'react';
import {act, renderHook} from '@testing-library/react';
import {Provider} from 'react-redux';
import MockAdapter from 'axios-mock-adapter';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {createAPI} from '../../services/api';
import {createStore} from '../../store/store';
import {fullOffers} from '../../mocks/offer';
import {RETRY_DELAY_MS} from '../../const';
import {useOfferLoader} from './use-offer-loader';

const [offer, other] = fullOffers;
function network(online: boolean) {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(online);
  act(() => {
    window.dispatchEvent(new Event(online ? 'online' : 'offline'));
  });
}
async function flush() {
  await act(async () => {
    for (let index = 0; index < 30; index++) {
      await Promise.resolve();
    }
  });
}
function setup(id: string | undefined = offer.id) {
  const api = createAPI();
  const mock = new MockAdapter(api);
  const store = createStore(api);
  function Wrapper({children}: {children: ReactNode}) {
    return <Provider store={store}>{children}</Provider>;
  }
  function success(reset = true) {
    if (reset) {
      mock.resetHandlers();
    }
    mock.onGet(`/offers/${offer.id}`).reply(200, offer);
    mock.onGet(`/offers/${offer.id}/nearby`).reply(200, []);
    mock.onGet(`/comments/${offer.id}`).reply(200, []);
  }
  const start = () => renderHook(({offerId}: {offerId: string | undefined}) => useOfferLoader(offerId), {wrapper: Wrapper, initialProps: {offerId: id}});
  return {mock, start, success};
}

beforeEach(() => {
  vi.useFakeTimers();
  network(true);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('offer loader network recovery', () => {
  it('retries a failed offline package once after reconnect and preserves manual retry', async () => {
    network(false);
    const {mock, start, success} = setup();
    mock.onGet().reply(503);
    const {result} = start();
    await flush();
    await act(() => vi.advanceTimersByTimeAsync(RETRY_DELAY_MS * 2));
    expect(result.current.status).toBe('error');
    success();
    network(true);
    await flush();
    expect(result.current.status).toBe('success');
    expect(mock.history.get).toHaveLength(12);
    network(true);
    await flush();
    expect(mock.history.get).toHaveLength(12);
    act(() => {
      result.current.retry();
    });
    await flush();
    expect(mock.history.get).toHaveLength(15);
  });

  it('does not retry a pending HTTP 400 after reconnect', async () => {
    network(false);
    const {mock, start, success} = setup();
    let finish: ((response: [number]) => void) | undefined;
    mock.onGet(`/offers/${offer.id}`).replyOnce(() => new Promise((resolve) => {
      finish = resolve;
    }));
    success(false);
    const {result} = start();
    await flush();
    network(true);
    act(() => {
      finish?.([400]);
    });
    await flush();
    expect(result.current.status).toBe('error');
    expect(mock.history.get).toHaveLength(3);
  });

  it.each(['pending', 'retry-delay'])('retains reconnect during %s through a failing scheduled retry', async (timing) => {
    network(false);
    const {mock, start, success} = setup();
    let finish: ((response: [number]) => void) | undefined;
    mock.onGet(`/offers/${offer.id}`).replyOnce(() => new Promise((resolve) => {
      finish = resolve;
    }));
    mock.onGet(`/offers/${offer.id}`).replyOnce(503);
    mock.onGet(`/offers/${offer.id}`).replyOnce(503);
    success(false);
    const {result} = start();
    await flush();
    if (timing === 'pending') {
      network(true);
    }
    act(() => {
      finish?.([503]);
    });
    await flush();
    expect(result.current.status).toBe('loading');
    expect(mock.history.get).toHaveLength(3);
    if (timing === 'retry-delay') {
      network(true);
    }
    await act(() => vi.advanceTimersByTimeAsync(RETRY_DELAY_MS - 1));
    expect(mock.history.get).toHaveLength(3);
    await act(() => vi.advanceTimersByTimeAsync(RETRY_DELAY_MS + 1));
    expect(result.current.status).toBe('success');
    expect(mock.history.get).toHaveLength(12);
    network(true);
    await act(() => vi.advanceTimersByTimeAsync(RETRY_DELAY_MS * 3));
    expect(mock.history.get).toHaveLength(12);
  });

  it('aborts pending recovery requests and ignores their late failures after unmount', async () => {
    network(false);
    const {mock, start} = setup();
    mock.onGet().reply(503);
    const {unmount} = start();
    await flush();
    await act(() => vi.advanceTimersByTimeAsync(RETRY_DELAY_MS * 2));
    mock.resetHandlers();
    const finish: ((response: [number]) => void)[] = [];
    mock.onGet().reply(() => new Promise((resolve) => {
      finish.push(resolve);
    }));
    network(true);
    await flush();
    expect(mock.history.get).toHaveLength(12);
    const recovery = mock.history.get.slice(9);
    expect(recovery.every(({signal}) => signal?.aborted === false)).toBe(true);
    unmount();
    expect(recovery.every(({signal}) => signal?.aborted === true)).toBe(true);
    act(() => {
      for (const resolve of finish) {
        resolve([503]);
      }
    });
    await flush();
    await act(() => vi.advanceTimersByTimeAsync(RETRY_DELAY_MS * 3));
    network(false);
    network(true);
    await flush();
    expect(mock.history.get).toHaveLength(12);
  });

  it('cancels a scheduled recovery retry on unmount', async () => {
    network(false);
    const {mock, start} = setup();
    mock.onGet().reply(503);
    const {unmount} = start();
    await flush();
    await act(() => vi.advanceTimersByTimeAsync(RETRY_DELAY_MS * 2));
    mock.resetHandlers();
    mock.onGet().reply(503);
    network(true);
    await flush();
    expect(mock.history.get).toHaveLength(12);
    const recovery = mock.history.get.slice(9);
    expect(recovery.every(({signal}) => signal?.aborted === false)).toBe(true);
    await act(() => vi.advanceTimersByTimeAsync(RETRY_DELAY_MS - 1));
    unmount();
    expect(recovery.every(({signal}) => signal?.aborted === true)).toBe(true);
    await act(() => vi.advanceTimersByTimeAsync(RETRY_DELAY_MS * 3));
    expect(mock.history.get).toHaveLength(12);
  });

  it('does not loop when a recovery package also fails online', async () => {
    network(false);
    const {mock, start} = setup();
    mock.onGet().reply(503);
    const {result} = start();
    await flush();
    await act(() => vi.advanceTimersByTimeAsync(RETRY_DELAY_MS * 2));
    network(true);
    await flush();
    await act(() => vi.advanceTimersByTimeAsync(RETRY_DELAY_MS * 10));
    expect(result.current.status).toBe('error');
    expect(mock.history.get).toHaveLength(18);
    network(true);
    await flush();
    expect(mock.history.get).toHaveLength(18);
  });

  it.each(['success', 'not-found', 'idle', 'online-error'])('does not recover %s without a failed offline run', async (state) => {
    const {mock, start, success} = setup(state === 'idle' ? '' : offer.id);
    if (state === 'success') {
      success();
    } else {
      mock.onGet().reply(state === 'not-found' ? 404 : 400);
    }
    start();
    await flush();
    const count = mock.history.get.length;
    if (state !== 'online-error') {
      network(false);
    }
    network(true);
    await flush();
    expect(mock.history.get).toHaveLength(count);
  });

  it('does not resume an old id after navigation or unmount', async () => {
    network(false);
    const {mock, start} = setup();
    mock.onGet().reply(400);
    const {rerender, unmount} = start();
    await flush();
    rerender({offerId: other.id});
    await flush();
    network(true);
    await flush();
    expect(mock.history.get.filter(({url}) => url?.includes(offer.id))).toHaveLength(3);
    expect(mock.history.get.filter(({url}) => url?.includes(other.id))).toHaveLength(3);
    unmount();
    const count = mock.history.get.length;
    network(false);
    network(true);
    await flush();
    expect(mock.history.get).toHaveLength(count);
  });
});

it('does not recover a settled HTTP 400 on reconnect; manual retry still works', async () => {
  network(false);
  const {mock, start, success} = setup();
  mock.onGet().reply(400);
  const {result} = start();
  await flush();
  network(true);
  await flush();
  expect(result.current.status).toBe('error');
  expect(mock.history.get).toHaveLength(3);
  success();
  act(() => {
    result.current.retry();
  });
  await flush();
  expect(result.current.status).toBe('success');
  expect(mock.history.get).toHaveLength(6);
});
