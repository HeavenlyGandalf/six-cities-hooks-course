import {act, renderHook} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {usePersistentState} from './use-persistent-state';

const KEY = 'atomic-test';
const increment = (value: number) => value + 1;
const valid = (value: unknown): value is number => typeof value === 'number';
const mount = () => renderHook(() => usePersistentState(KEY, 0, valid, {storageEvents: 'latest'}));

function locks(request: (name: string, callback: () => number) => Promise<number>) {
  vi.stubGlobal('navigator', Object.create(navigator, {locks: {value: {request}}}));
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('persistent state atomic updates', () => {
  it('rereads storage inside the lock and publishes the transformed value', async () => {
    locks((_name, callback) => Promise.resolve(callback()));
    const {result} = mount();
    localStorage.setItem(KEY, '5');
    await act(async () => {
      expect(await result.current[3](increment)).toBe(6);
    });
    expect(result.current[0]).toBe(6);
    expect(localStorage.getItem(KEY)).toBe('6');
  });

  it('does not retry a transform that throws after lock acquisition', async () => {
    locks((_name, callback) => Promise.resolve().then(callback));
    const {result} = mount();
    const transform = vi.fn(() => {
      throw new Error('transform');
    });
    await expect(result.current[3](transform)).rejects.toThrow('transform');
    expect(transform).toHaveBeenCalledTimes(1);
  });

  it('falls back when locks reject and retains local updates when storage throws', async () => {
    locks(() => Promise.reject(new Error('unavailable')));
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const {result} = mount();
    await act(async () => {
      await result.current[3](increment);
      await result.current[3](increment);
    });
    expect(result.current[0]).toBe(2);
  });

  it('keeps a queued old-key update from replacing a newly selected key', async () => {
    let release: (() => void) | undefined;
    locks((_name, callback) => new Promise((resolve) => {
      release = () => {
        resolve(callback());
      };
    }));
    const {result, rerender} = renderHook(({key}) => usePersistentState(key, 0, valid), {initialProps: {key: KEY}});
    const update = result.current[3];
    const completion = update(increment);
    localStorage.setItem('other-key', '7');
    rerender({key: 'other-key'});
    await act(async () => {
      release?.();
      await completion;
    });
    expect(localStorage.getItem(KEY)).toBe('1');
    expect(result.current[0]).toBe(7);
  });

  it('retains failed writes across readable stale storage and retries the local value', async () => {
    localStorage.setItem(KEY, '0');
    const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    const {result} = mount();
    await act(async () => {
      await result.current[3](increment);
    });
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', {key: KEY, newValue: '0', storageArea: localStorage}));
    });
    expect(result.current[0]).toBe(1);
    await act(async () => {
      await result.current[3](increment);
    });
    expect(result.current[0]).toBe(2);
    write.mockRestore();
    await act(async () => {
      await result.current[3](increment);
    });
    expect(result.current[0]).toBe(3);
    expect(localStorage.getItem(KEY)).toBe('3');
  });

  it('uses the original configuration when an old-key lock runs after configuration changes', async () => {
    let release: (() => void) | undefined;
    locks((_name, callback) => new Promise((resolve) => {
      release = () => {
        resolve(callback());
      };
    }));
    localStorage.setItem(KEY, '4');
    const positive = (value: unknown): value is number => typeof value === 'number' && value > 0;
    const negative = (value: unknown): value is number => typeof value === 'number' && value < 0;
    const {result, rerender} = renderHook(({key, initial, validate}) => usePersistentState(key, initial, validate), {
      initialProps: {key: KEY, initial: 1, validate: positive},
    });
    const completion = result.current[3](increment);
    rerender({key: 'negative-key', initial: -10, validate: negative});
    await act(async () => {
      release?.();
      await completion;
    });
    expect(localStorage.getItem(KEY)).toBe('5');
    expect(result.current[0]).toBe(-10);
  });

  it('ignores stale event payloads, but accepts clear and malformed current storage', () => {
    const {result} = mount();
    localStorage.setItem(KEY, '9');
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', {key: KEY, newValue: '1', storageArea: localStorage}));
    });
    expect(result.current[0]).toBe(9);
    localStorage.setItem(KEY, 'broken');
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', {key: KEY, newValue: '9', storageArea: localStorage}));
    });
    expect(result.current[0]).toBe(0);
    localStorage.clear();
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', {key: null, storageArea: localStorage}));
    });
    expect(result.current[0]).toBe(0);
  });
});
