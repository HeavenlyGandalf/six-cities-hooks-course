import {use, useCallback, useLayoutEffect, useRef} from 'react';
import {NavigationRouterContext} from '../../contexts/navigation-router-context';
import {clearCatalogSnapshot, saveCatalogSnapshot, saveScrollPosition, type CatalogSnapshot} from '../../store/city/city';
import {selectCatalogSnapshot, selectScrollPosition} from '../../store/city/selectors';
import {useAppDispatch, useAppSelector} from '../use-app-store/use-app-store';

// Снимок содержит только значения; window и DOM остаются в эффектах.
export function useScrollRestoration(key: string) {
  const router = use(NavigationRouterContext);
  const dispatch = useAppDispatch();
  const snapshot = useAppSelector((state) => selectCatalogSnapshot(state, key));
  const position = useAppSelector((state) => selectScrollPosition(state, key));
  const latestCatalogRef = useRef<Omit<CatalogSnapshot, 'scrollY'> | undefined>(undefined);
  const restoredKeyRef = useRef<string | null>(null);
  const updateCatalog = useCallback((catalog: Omit<CatalogSnapshot, 'scrollY'>) => {
    latestCatalogRef.current = catalog;
  }, []);
  useLayoutEffect(() => {
    let captured = false;
    const capture = () => {
      if (captured) {
        return;
      }
      captured = true;
      const scrollY = window.scrollY;
      dispatch(saveScrollPosition({key, scrollY}));
      if (latestCatalogRef.current) {
        dispatch(saveCatalogSnapshot({key, snapshot: {...latestCatalogRef.current, scrollY}}));
      }
    };
    const unsubscribe = router?.subscribe(({location}) => {
      if (location.key !== key) {
        capture();
      }
    });
    const resumeCapture = () => {
      captured = false;
    };
    window.addEventListener('pagehide', capture);
    window.addEventListener('pageshow', resumeCapture);
    return () => {
      unsubscribe?.();
      window.removeEventListener('pagehide', capture);
      window.removeEventListener('pageshow', resumeCapture);
      // MemoryRouter не предоставляет subscribe; layout cleanup предшествует
      // прокрутке следующей страницы. У data router capture уже был до commit.
      if (!router) {
        capture();
      }
    };
  }, [dispatch, key, router]);

  const restore = useCallback((scrollY: number, hash = '') => {
    if (restoredKeyRef.current !== key) {
      restoredKeyRef.current = key;
      let targetId = hash.slice(1);
      try {
        targetId = decodeURIComponent(targetId);
      } catch {
        // Некорректное URI-кодирование не мешает обычному восстановлению окна.
        targetId = '';
      }
      const target = targetId ? document.getElementById(targetId) : null;
      if (target) {
        target.scrollIntoView();
        return;
      }
      window.scrollTo(0, scrollY);
    }
  }, [key]);
  const clear = useCallback(() => {
    dispatch(clearCatalogSnapshot(key));
  }, [dispatch, key]);
  const resetRestore = useCallback(() => {
    restoredKeyRef.current = null;
  }, []);
  return {snapshot, position, restore, clear, updateCatalog, resetRestore};
}
