import {useCallback, useLayoutEffect, useState} from 'react';

// Сравниваем именно последовательность id: обновление полей карточки не меняет порции.
export function usePagedList<T extends {id: string}>(items: T[], pageSize: number) {
  const identity = JSON.stringify([pageSize, items.map((item) => item.id)]);
  const [previousIdentity, setPreviousIdentity] = useState(identity);
  const [storedPageCount, setStoredPageCount] = useState(1);
  const [sentinel, setSentinel] = useState<HTMLDivElement | null>(null);
  const maxPages = Math.max(1, Math.ceil(items.length / pageSize));
  if (previousIdentity !== identity) {
    setPreviousIdentity(identity);
    setStoredPageCount(1);
  }
  const currentCount = previousIdentity === identity ? storedPageCount : 1;
  const hasMore = currentCount < maxPages;
  const setPageCount = useCallback((count: number) => {
    setStoredPageCount(Math.max(1, Math.min(maxPages, count)));
  }, [maxPages]);
  const reset = useCallback(() => {
    setStoredPageCount(1);
  }, []);

  useLayoutEffect(() => {
    if (!sentinel || !hasMore) {
      return undefined;
    }
    let active = true;
    const observer = new IntersectionObserver((entries) => {
      if (active && entries.some((entry) => entry.isIntersecting)) {
        // Один callback может содержать несколько записей одного пересечения.
        active = false;
        observer.disconnect();
        setStoredPageCount((count) => Math.min(maxPages, count + 1));
      }
    });
    observer.observe(sentinel);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [sentinel, hasMore, currentCount, identity, maxPages]);

  return {visibleItems: items.slice(0, currentCount * pageSize), pageCount: currentCount, hasMore, sentinelRef: setSentinel, setPageCount, reset};
}
