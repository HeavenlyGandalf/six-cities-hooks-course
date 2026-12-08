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
  vi.unstubAllGlobals();
});

describe('recently viewed concurrent documents', () => {
  it.each([
    {first: 'a', second: 'd', expected: ['d', 'a', 'b']},
    {first: 'd', second: 'a', expected: ['a', 'd', 'b']},
  ])('preserves both visits when $first commits before $second', async ({first, second, expected}) => {
    mockLocks();
    localStorage.setItem(RECENTLY_VIEWED_KEY, '["b","d","c"]');
    const left = mountOwner();
    const right = mountOwner();
    await act(async () => {
      left.store.dispatch(recordRecentlyViewed(first));
      right.store.dispatch(recordRecentlyViewed(second));
    });
    const durable = localStorage.getItem(RECENTLY_VIEWED_KEY);
    expect(JSON.parse(durable ?? 'null')).toEqual(expected);
    await act(async () => notify(durable));
    expect(left.store.getState().recentlyViewed.ids).toEqual(expected);
    expect(right.store.getState().recentlyViewed.ids).toEqual(expected);
    left.unmount();
    right.unmount();
    expect(mountOwner().store.getState().recentlyViewed.ids).toEqual(expected);
  });

  it('reads durable history when an older storage notification arrives late', async () => {
    mockLocks();
    localStorage.setItem(RECENTLY_VIEWED_KEY, '["b","d","c"]');
    const {store} = mountOwner();
    localStorage.setItem(RECENTLY_VIEWED_KEY, '["d","a","b"]');
    await act(async () => notify('["a","b","d"]'));
    expect(store.getState().recentlyViewed.ids).toEqual(['d', 'a', 'b']);
    expect(localStorage.getItem(RECENTLY_VIEWED_KEY)).toBe('["d","a","b"]');
  });
});
