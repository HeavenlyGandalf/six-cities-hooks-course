import {act, renderHook} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {useOnlineStatus} from './use-online-status';

function network(online: boolean) {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(online);
  act(() => {
    window.dispatchEvent(new Event(online ? 'online' : 'offline'));
  });
}

afterEach(() => vi.restoreAllMocks());

describe('useOnlineStatus', () => {
  it('reads the browser snapshot and updates every consumer in StrictMode', () => {
    network(true);
    const first = renderHook(useOnlineStatus, {reactStrictMode: true});
    const second = renderHook(useOnlineStatus);
    expect(first.result.current).toBe(true);
    network(false);
    expect(first.result.current).toBe(false);
    expect(second.result.current).toBe(false);
    first.unmount();
    network(true);
    expect(second.result.current).toBe(true);
  });

  it('starts offline and removes both event subscriptions on unmount', () => {
    network(false);
    const add = vi.spyOn(window, 'addEventListener');
    const remove = vi.spyOn(window, 'removeEventListener');
    const {result, unmount} = renderHook(useOnlineStatus);
    expect(result.current).toBe(false);
    const listener = add.mock.calls.find(([event]) => event === 'online')?.[1];
    unmount();
    expect(remove).toHaveBeenCalledWith('online', listener);
    expect(remove).toHaveBeenCalledWith('offline', listener);
  });
});
