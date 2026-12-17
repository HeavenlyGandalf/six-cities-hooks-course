import {StrictMode, type PropsWithChildren} from 'react';
import {Provider} from 'react-redux';
import {act, renderHook} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {createStore} from '../../store/store';
import {recordRecentlyViewed} from '../../store/recently-viewed/recently-viewed';
import {RECENTLY_VIEWED_KEY, useRecentlyViewed} from './use-recently-viewed';

function mountOwner(store = createStore()) {
  const wrapper = ({children}: PropsWithChildren) => <StrictMode><Provider store={store}>{children}</Provider></StrictMode>;
  return {...renderHook(useRecentlyViewed, {wrapper}), store};
}

// Two Redux providers represent independent documents. The test controls delivery of
// storage notifications, which real browsers do not send to the writing document.
function notify(raw: string | null) {
  window.dispatchEvent(new StorageEvent('storage', {
    key: RECENTLY_VIEWED_KEY, newValue: raw, storageArea: localStorage,
  }));
}

function mockLocks() {
  let tail = Promise.resolve();
  const request = vi.fn((_name: string, callback: () => unknown) => {
    const result = tail.then(callback);
    tail = result.then(() => undefined);
    return result;
  });
  vi.stubGlobal('navigator', Object.create(navigator, {locks: {value: {request}}}));
  return request;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('recently viewed concurrent documents', () => {
  it.each([
    {first: 'a', second: 'd', expected: ['d', 'a', 'b', 'c']},
    {first: 'd', second: 'a', expected: ['a', 'd', 'b', 'c']},
  ])('preserves both visits when $first commits before $second', async ({first, second, expected}) => {
    mockLocks();
    localStorage.setItem(RECENTLY_VIEWED_KEY, '["b","d","c"]');
    const left = mountOwner();
    const right = mountOwner();
    await act(async () => {
      left.store.dispatch(recordRecentlyViewed(first));
      right.store.dispatch(recordRecentlyViewed(second));
      await Promise.resolve();
    });
    const durable = localStorage.getItem(RECENTLY_VIEWED_KEY);
    expect(JSON.parse(durable ?? 'null')).toEqual(expected);
    await act(async () => {
      notify(durable);
      await Promise.resolve();
    });
    expect(left.store.getState().recentlyViewed.ids).toEqual(expected);
    expect(right.store.getState().recentlyViewed.ids).toEqual(expected);
    left.unmount();
    right.unmount();
    expect(mountOwner().store.getState().recentlyViewed.ids).toEqual(expected);
  });

  it('keeps visits queued during a lock wait across a same-store owner remount', async () => {
    const callbacks: (() => void)[] = [];
    function enqueue(_name: string, callback: () => unknown) {
      return new Promise((resolve) => {
        function release() {
          resolve(callback());
        }
        callbacks.push(release);
      });
    }
    const request = vi.fn(enqueue);
    vi.stubGlobal('navigator', Object.create(navigator, {locks: {value: {request}}}));
    localStorage.setItem(RECENTLY_VIEWED_KEY, '["b","d","c"]');
    const owner = mountOwner();
    act(() => {
      owner.store.dispatch(recordRecentlyViewed('a'));
    });
    act(() => {
      owner.store.dispatch(recordRecentlyViewed('d'));
    });
    expect(owner.store.getState().recentlyViewed.ids).toEqual(['d', 'a', 'b', 'c']);
    owner.unmount();
    mountOwner(owner.store);
    expect(request).toHaveBeenCalledTimes(1);
    await act(async () => {
      callbacks.shift()?.();
      await Promise.resolve();
    });
    expect(request).toHaveBeenCalledTimes(2);
    expect(owner.store.getState().recentlyViewed.ids).toEqual(['d', 'a', 'b', 'c']);
    await act(async () => {
      callbacks.shift()?.();
      await Promise.resolve();
    });
    expect(request).toHaveBeenCalledTimes(2);
    expect(localStorage.getItem(RECENTLY_VIEWED_KEY)).toBe('["d","a","b","c"]');
    expect(owner.store.getState().recentlyViewed.ids).toEqual(['d', 'a', 'b', 'c']);
  });

  it('records a real revisit of the local head after an undelivered remote visit', async () => {
    mockLocks();
    localStorage.setItem(RECENTLY_VIEWED_KEY, '["b","d","c"]');
    const {store} = mountOwner();
    localStorage.setItem(RECENTLY_VIEWED_KEY, '["d","b","c"]');
    await act(async () => {
      store.dispatch(recordRecentlyViewed('b'));
      await Promise.resolve();
    });
    expect(localStorage.getItem(RECENTLY_VIEWED_KEY)).toBe('["b","d","c"]');
  });

  it('preserves local visits while writes fail but reads still work', async () => {
    localStorage.setItem(RECENTLY_VIEWED_KEY, '["b"]');
    const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    const {store} = mountOwner();
    await act(async () => {
      store.dispatch(recordRecentlyViewed('a'));
      await Promise.resolve();
    });
    await act(async () => {
      store.dispatch(recordRecentlyViewed('d'));
      await Promise.resolve();
    });
    expect(store.getState().recentlyViewed.ids).toEqual(['d', 'a', 'b']);
    write.mockRestore();
  });

  it.each(['absent', 'rejected'])('keeps sequential single-document visits when Web Locks are %s', async (mode) => {
    const request = vi.fn(() => Promise.reject(new Error('unavailable')));
    const manager = mode === 'absent' ? undefined : {request};
    vi.stubGlobal('navigator', Object.create(navigator, {locks: {value: manager}}));
    localStorage.setItem(RECENTLY_VIEWED_KEY, '["b"]');
    const {store} = mountOwner();
    await act(async () => {
      store.dispatch(recordRecentlyViewed('a'));
      await Promise.resolve();
    });
    await act(async () => {
      store.dispatch(recordRecentlyViewed('d'));
      await Promise.resolve();
    });
    expect(store.getState().recentlyViewed.ids).toEqual(['d', 'a', 'b']);
    expect(localStorage.getItem(RECENTLY_VIEWED_KEY)).toBe('["d","a","b"]');
  });

  it('reads durable history when an older storage notification arrives late', async () => {
    mockLocks();
    localStorage.setItem(RECENTLY_VIEWED_KEY, '["b","d","c"]');
    const {store} = mountOwner();
    localStorage.setItem(RECENTLY_VIEWED_KEY, '["d","a","b"]');
    await act(async () => {
      notify('["a","b","d"]');
      await Promise.resolve();
    });
    expect(store.getState().recentlyViewed.ids).toEqual(['d', 'a', 'b']);
    expect(localStorage.getItem(RECENTLY_VIEWED_KEY)).toBe('["d","a","b"]');
  });
});
