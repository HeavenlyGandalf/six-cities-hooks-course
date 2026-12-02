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
    window.addEventListener('pagehide', capture);
    return () => {
      unsubscribe?.();
      window.removeEventListener('pagehide', capture);
      // MemoryRouter не предоставляет subscribe; layout cleanup предшествует
      // прокрутке следующей страницы. У data router capture уже был до commit.
      if (!router) {
        capture();
      }
    };
  }, [dispatch, key, router]);

  const restore = useCallback((scrollY: number) => {
    if (restoredKeyRef.current !== key) {
      restoredKeyRef.current = key;
      window.scrollTo(0, scrollY);
    }
  }, [key]);
  const clear = useCallback(() => {
    dispatch(clearCatalogSnapshot(key));
  }, [dispatch, key]);
  return {snapshot, position, restore, clear, updateCatalog};
}
