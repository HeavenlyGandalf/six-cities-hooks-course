import {useLayoutEffect, useRef} from 'react';
import {useAppDispatch, useAppSelector} from '../use-app-store/use-app-store';
import {usePersistentState} from '../use-persistent-state/use-persistent-state';
import {acknowledgeRecentlyViewed, claimRecentlyViewed, normalizeRecentIds, restoreRecentlyViewed} from '../../store/recently-viewed/recently-viewed';
import {selectRecentlyViewedState} from '../../store/recently-viewed/selectors';
import {STORAGE_PREFIX} from '../../course-parameters';

export const RECENTLY_VIEWED_KEY = `${STORAGE_PREFIX}-recently-viewed`;
const EMPTY_IDS: string[] = [];
const validateIds = (value: unknown): value is string[] => Array.isArray(value) && value.every((id: unknown) => typeof id === 'string');

// One owner persists visit operations, never an out-of-date Redux snapshot.
export function useRecentlyViewed(): void {
  const dispatch = useAppDispatch();
  const {pending, claimed} = useAppSelector(selectRecentlyViewedState);
  const [persistedIds, , , update] = usePersistentState(RECENTLY_VIEWED_KEY, EMPTY_IDS, validateIds, {storageEvents: 'latest'});
  const observedRef = useRef<string[] | null>(null);
  const startedRef = useRef<number | null>(null);

  useLayoutEffect(() => {
    if (observedRef.current !== persistedIds) {
      observedRef.current = persistedIds;
      dispatch(restoreRecentlyViewed(persistedIds));
      const normalized = normalizeRecentIds(persistedIds);
      if (JSON.stringify(normalized) !== JSON.stringify(persistedIds)) {
        void update(normalizeRecentIds);
      }
    }
  }, [dispatch, persistedIds, update]);

  useLayoutEffect(() => {
    if (!pending?.length || claimed !== undefined) {
      return;
    }
    const sequence = pending[pending.length - 1].sequence;
    if (startedRef.current === sequence) {
      return;
    }
    startedRef.current = sequence;
    dispatch(claimRecentlyViewed(sequence));
    void update((stored) => {
      const next = pending.reduce((ids, visit) => normalizeRecentIds([visit.id, ...ids]), normalizeRecentIds(stored));
      // Restore and acknowledge synchronously inside the lock: a later storage
      // notification cannot be overwritten by an older promise continuation.
      dispatch(restoreRecentlyViewed(next));
      dispatch(acknowledgeRecentlyViewed(sequence));
      return next;
    });
  }, [dispatch, pending, claimed, update]);
}
