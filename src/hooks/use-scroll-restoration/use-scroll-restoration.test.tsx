import {Provider} from 'react-redux';
import {act, renderHook} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';
import type {ReactNode} from 'react';
import {createMemoryRouter} from 'react-router';
import {NavigationRouterContext} from '../../contexts/navigation-router-context';
import {createStore} from '../../store/store';
import {saveCatalogSnapshot, saveScrollPosition} from '../../store/city/city';
import {useScrollRestoration} from './use-scroll-restoration';

describe('useScrollRestoration', () => {
  it('reads serializable snapshots, restores once per key and can invalidate a catalog', () => {
    const store = createStore();
    const snapshot = {listKey: 'Paris', ids: ['one'], pageCount: 3, scrollY: 450};
    store.dispatch(saveCatalogSnapshot({key: 'first', snapshot}));
    store.dispatch(saveScrollPosition({key: 'first', scrollY: 450}));
    const wrapper = ({children}: {children: ReactNode}) => <Provider store={store}>{children}</Provider>;
    const scroll = vi.spyOn(window, 'scrollTo');
    const {result, rerender} = renderHook((key) => useScrollRestoration(key), {initialProps: 'first', wrapper});
    expect(result.current.snapshot).toEqual(snapshot);
    expect(result.current.position).toBe(450);
    act(() => {
      result.current.restore(450);
      result.current.restore(999);
    });
    expect(scroll).toHaveBeenCalledExactlyOnceWith(0, 450);
    act(() => {
      result.current.clear();
    });
    expect(result.current.snapshot).toBeUndefined();
    rerender('second');
    expect(result.current.position).toBeUndefined();
    act(() => {
      result.current.restore(0);
    });
    expect(scroll).toHaveBeenLastCalledWith(0, 0);
  });

  it('captures the latest metadata on pagehide, once, and removes listeners on unmount', () => {
    const store = createStore();
    const wrapper = ({children}: {children: ReactNode}) => <Provider store={store}>{children}</Provider>;
    const {result, unmount} = renderHook(() => useScrollRestoration('entry'), {wrapper});
    act(() => {
      result.current.updateCatalog({listKey: 'catalog', ids: ['a', 'b'], pageCount: 2});
    });
    vi.spyOn(window, 'scrollY', 'get').mockReturnValue(620);
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(store.getState().city.catalogSnapshots.entry).toEqual({listKey: 'catalog', ids: ['a', 'b'], pageCount: 2, scrollY: 620});
    const state = store.getState();
    unmount();
    window.dispatchEvent(new Event('pagehide'));
    expect(store.getState()).toBe(state);
  });

  it('supports MemoryRouter fallback cleanup without catalog metadata', () => {
    const store = createStore();
    const wrapper = ({children}: {children: ReactNode}) => <Provider store={store}>{children}</Provider>;
    vi.spyOn(window, 'scrollY', 'get').mockReturnValue(123);
    const {unmount} = renderHook(() => useScrollRestoration('fallback'), {wrapper});
    unmount();
    expect(store.getState().city.scrollPositions.fallback).toBe(123);
    expect(store.getState().city.catalogSnapshots.fallback).toBeUndefined();
  });

  it('captures updated metadata on navigation after a bfcache pageshow', async () => {
    const store = createStore();
    const router = createMemoryRouter([{path: '*', element: null}], {initialEntries: [{pathname: '/', key: 'entry'}]});
    const wrapper = ({children}: {children: ReactNode}) => <Provider store={store}><NavigationRouterContext value={router}>{children}</NavigationRouterContext></Provider>;
    const {result, unmount} = renderHook(() => useScrollRestoration('entry'), {wrapper});
    const scrollY = vi.spyOn(window, 'scrollY', 'get').mockReturnValue(620);
    act(() => {
      result.current.updateCatalog({listKey: 'catalog', ids: ['a', 'b'], pageCount: 2});
      window.dispatchEvent(new PageTransitionEvent('pagehide', {persisted: true}));
    });
    expect(store.getState().city.catalogSnapshots.entry?.scrollY).toBe(620);
    act(() => {
      window.dispatchEvent(new PageTransitionEvent('pageshow', {persisted: true}));
      result.current.updateCatalog({listKey: 'catalog', ids: ['a', 'b', 'c'], pageCount: 3});
    });
    scrollY.mockReturnValue(980);
    await act(async () => {
      await router.navigate('/next');
    });
    expect(store.getState().city.catalogSnapshots.entry).toEqual({listKey: 'catalog', ids: ['a', 'b', 'c'], pageCount: 3, scrollY: 980});
    unmount();
    const state = store.getState();
    window.dispatchEvent(new PageTransitionEvent('pageshow', {persisted: true}));
    window.dispatchEvent(new Event('pagehide'));
    expect(store.getState()).toBe(state);
  });
});
