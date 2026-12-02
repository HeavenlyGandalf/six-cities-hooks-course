import {StrictMode} from 'react';
import {act, render, renderHook} from '@testing-library/react';
import {beforeEach, describe, expect, it} from 'vitest';
import {installIntersectionObserver, MockIntersectionObserver} from '../../mocks/intersection-observer';
import {usePagedList} from './use-paged-list';

const items = Array.from({length: 12}, (_, index) => ({id: String(index), title: 'old'}));

describe('usePagedList', () => {
  beforeEach(installIntersectionObserver);

  it('pages, clamps the count and resets synchronously on order, composition and size changes', () => {
    const {result, rerender} = renderHook((props) => usePagedList(props.items, props.size), {initialProps: {items, size: 4}});
    expect(result.current.visibleItems).toHaveLength(4);
    act(() => {
      result.current.setPageCount(99);
    });
    expect(result.current.visibleItems).toHaveLength(12);
    expect(result.current.hasMore).toBe(false);
    rerender({items: items.map((item) => ({...item, title: 'new'})), size: 4});
    expect(result.current.pageCount).toBe(3);
    expect(result.current.visibleItems[0].title).toBe('new');
    rerender({items: [...items].reverse(), size: 4});
    expect(result.current.pageCount).toBe(1);
    act(() => {
      result.current.setPageCount(2);
    });
    rerender({items: items.slice(1), size: 4});
    expect(result.current.pageCount).toBe(1);
    act(() => {
      result.current.setPageCount(2);
    });
    rerender({items, size: 2});
    expect(result.current.visibleItems).toHaveLength(2);
    act(() => {
      result.current.setPageCount(0);
    });
    expect(result.current.pageCount).toBe(1);
    act(() => {
      result.current.setPageCount(2); result.current.reset();
    });
    expect(result.current.pageCount).toBe(1);
    rerender({items: [], size: 4});
    expect(result.current.visibleItems).toEqual([]);
    expect(result.current.hasMore).toBe(false);
  });

  it('observes only the current sentinel and ignores false, repeated and late callbacks in StrictMode', () => {
    function List({nodeKey = 'first'}: {nodeKey?: string}) {
      const list = usePagedList(items, 4);
      return <><output>{list.visibleItems.length}</output>{list.hasMore && <div key={nodeKey} ref={list.sentinelRef} />}</>;
    }
    const view = render(<StrictMode><List /></StrictMode>);
    const first = MockIntersectionObserver.instances.at(-1);
    act(() => {
      first?.intersect(false);
    });
    expect(view.getByRole('status')).toHaveTextContent('4');
    act(() => {
      first?.intersect(); first?.intersect();
    });
    expect(view.getByRole('status')).toHaveTextContent('8');
    const second = MockIntersectionObserver.instances.at(-1);
    view.rerender(<StrictMode><List nodeKey="replacement" /></StrictMode>);
    expect(second?.disconnect).toHaveBeenCalled();
    act(() => {
      second?.intersect();
    });
    expect(view.getByRole('status')).toHaveTextContent('8');
    const current = MockIntersectionObserver.instances.at(-1);
    act(() => {
      current?.intersect();
    });
    expect(view.getByRole('status')).toHaveTextContent('12');
    view.unmount();
    act(() => {
      current?.intersect();
    });
    expect(current?.disconnect).toHaveBeenCalled();
  });
});
