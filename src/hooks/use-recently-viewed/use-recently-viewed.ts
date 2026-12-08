import {useLayoutEffect, useRef} from 'react';
import {useAppDispatch, useAppSelector} from '../use-app-store/use-app-store';
import {usePersistentState} from '../use-persistent-state/use-persistent-state';
import {restoreRecentlyViewed} from '../../store/recently-viewed/recently-viewed';
import {selectRecentlyViewedState} from '../../store/recently-viewed/selectors';
import {STORAGE_PREFIX} from '../../variant';

export const RECENTLY_VIEWED_KEY = `${STORAGE_PREFIX}-recently-viewed`;
const EMPTY_IDS: string[] = [];
const validateIds = (value: unknown): value is string[] => Array.isArray(value) && value.every((id: unknown) => typeof id === 'string');

// Один владелец над Router/Activity: все потребители читают общий Redux.
export function useRecentlyViewed(): void {
  const dispatch = useAppDispatch();
  const {ids, initialized} = useAppSelector(selectRecentlyViewedState);
  const [persistedIds, persist] = usePersistentState(RECENTLY_VIEWED_KEY, EMPTY_IDS, validateIds);
  // Новый владелец всегда принимает storage, даже если этот Redux уже гидратирован.
  const observedRef = useRef<string[] | null>(null);

  useLayoutEffect(() => {
    // Сначала принимаем гидратацию или событие другой вкладки; только следующий
    // render может отправить канонические Redux IDs обратно в H6.
    if (!initialized || observedRef.current !== persistedIds) {
      observedRef.current = persistedIds;
      dispatch(restoreRecentlyViewed(persistedIds));
      return;
    }
    if (JSON.stringify(ids) !== JSON.stringify(persistedIds)) {
      observedRef.current = ids;
      persist(ids);
    }
  }, [dispatch, ids, initialized, persistedIds, persist]);
}
