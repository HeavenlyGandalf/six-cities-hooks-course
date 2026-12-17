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

function receive(raw: string | null, key: string | null = RECENTLY_VIEWED_KEY) {
  act(() => {
    if (key === null) {
      localStorage.clear();
    } else if (raw === null) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, raw);
      const write: unknown = Object.getOwnPropertyDescriptor(Storage.prototype, 'setItem')?.value;
      if (vi.isMockFunction(write)) {
        write.mockClear();
      }
    }
    window.dispatchEvent(new StorageEvent('storage', {key, newValue: raw, storageArea: localStorage}));
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('useRecentlyViewed persistence owner', () => {
  it('accepts storage changed while the owner was absent when remounting the same store', () => {
    const owner = mountOwner();
    act(() => {
      owner.store.dispatch(recordRecentlyViewed('old'));
    });
    owner.unmount();
    localStorage.setItem(RECENTLY_VIEWED_KEY, '["remote"]');
    const write = vi.spyOn(Storage.prototype, 'setItem');
    mountOwner(owner.store);
    expect(owner.store.getState().recentlyViewed.ids).toEqual(['remote']);
    expect(localStorage.getItem(RECENTLY_VIEWED_KEY)).toBe('["remote"]');
    expect(write).not.toHaveBeenCalled();
  });

  it('hydrates before writing, persists IDs only and restores on remount', () => {
    localStorage.setItem(RECENTLY_VIEWED_KEY, '["saved"]');
    const write = vi.spyOn(Storage.prototype, 'setItem');
    const owner = mountOwner();
    expect(owner.store.getState().recentlyViewed.ids).toEqual(['saved']);
    expect(write).not.toHaveBeenCalled();
    act(() => {
      owner.store.dispatch(recordRecentlyViewed('new'));
      owner.store.dispatch(recordRecentlyViewed('new'));
    });
    expect(localStorage.getItem(RECENTLY_VIEWED_KEY)).toBe('["new","saved"]');
    expect(write).toHaveBeenCalledTimes(1);
    owner.unmount();
    const remount = mountOwner();
    expect(remount.store.getState().recentlyViewed.ids).toEqual(['new', 'saved']);
  });

  it('computes rapid additions from Redux without stale closures', () => {
    const {store} = mountOwner();
    act(() => {
      for (const id of ['a', 'b', 'c', 'd', 'b']) {
        store.dispatch(recordRecentlyViewed(id));
      }
    });
    expect(store.getState().recentlyViewed.ids).toEqual(['b', 'd', 'c', 'a']);
    expect(localStorage.getItem(RECENTLY_VIEWED_KEY)).toBe('["b","d","c","a"]');
  });

  it('accepts cross-tab updates, invalid values and clear without writing stale history back', () => {
    const {store} = mountOwner();
    act(() => {
      store.dispatch(recordRecentlyViewed('local'));
    });
    const write = vi.spyOn(Storage.prototype, 'setItem');
    receive('["remote"]');
    expect(store.getState().recentlyViewed.ids).toEqual(['remote']);
    expect(write).not.toHaveBeenCalled();
    receive('["ignored"]', 'another-key');
    expect(store.getState().recentlyViewed.ids).toEqual(['remote']);
    receive('[1]');
    expect(store.getState().recentlyViewed.ids).toEqual([]);
    receive('["again"]');
    receive(null, null);
    expect(store.getState().recentlyViewed.ids).toEqual([]);
    expect(write).not.toHaveBeenCalled();
    act(() => {
      store.dispatch(recordRecentlyViewed('after-clear'));
    });
    expect(localStorage.getItem(RECENTLY_VIEWED_KEY)).toBe('["after-clear"]');
  });

  it.each(['broken JSON', 'null', '{}', '42', '["a",false]'])('falls back safely for %s', (raw) => {
    localStorage.setItem(RECENTLY_VIEWED_KEY, raw);
    const {store} = mountOwner();
    expect(store.getState().recentlyViewed.ids).toEqual([]);
    act(() => {
      store.dispatch(recordRecentlyViewed('valid'));
    });
    expect(localStorage.getItem(RECENTLY_VIEWED_KEY)).toBe('["valid"]');
  });

  it('normalizes oversized, blank and duplicate persisted IDs once', () => {
    localStorage.setItem(RECENTLY_VIEWED_KEY, '["", "a", "a", "b", "c", "d", "e"]');
    const write = vi.spyOn(Storage.prototype, 'setItem');
    const {store} = mountOwner();
    expect(store.getState().recentlyViewed.ids).toEqual(['a', 'b', 'c', 'd']);
    expect(write).toHaveBeenCalledTimes(1);
  });

  it('keeps local updates working when storage reads and writes fail', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    const {store, rerender} = mountOwner();
    act(() => {
      store.dispatch(recordRecentlyViewed('first'));
    });
    rerender();
    act(() => {
      store.dispatch(recordRecentlyViewed('second'));
    });
    expect(store.getState().recentlyViewed.ids).toEqual(['second', 'first']);
  });
});
