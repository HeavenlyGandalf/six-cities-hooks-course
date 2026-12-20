import {useCallback, useEffect, useState} from 'react';
import {RequestStatus, RETRY_DELAY_MS} from '../../const';
import {canRetryOffer, OFFER_RETRY_BUDGET} from '../../utils/offer-retry';
import type {ApiError} from '../../types/api-error';
import {fetchOffer, fetchNearby} from '../../store/offer/thunks';
import {fetchReviews} from '../../store/reviews/thunks';
import {selectOfferState} from '../../store/offer/selectors';
import {selectReviewsState} from '../../store/reviews/selectors';
import {getOnlineSnapshot, subscribeOnlineStatus} from '../use-online-status/use-online-status';
import {useAppDispatch, useAppSelector} from '../use-app-store/use-app-store';

type Status = typeof RequestStatus[keyof typeof RequestStatus];
interface LoadRun {
  id: string;
  attempt: number;
  status: Status;
  error: ApiError | null;
}

export function useOfferLoader(offerId: string | undefined) {
  const dispatch = useAppDispatch();
  const offerState = useAppSelector(selectOfferState);
  const reviewState = useAppSelector(selectReviewsState);
  const [attempt, setAttempt] = useState(0);
  const [run, setRun] = useState<LoadRun | null>(null);
  const retry = useCallback(() => {
    setAttempt((previous) => previous + 1);
  }, []);

  useEffect(() => {
    if (!offerId) {
      // eslint-disable-next-line @eslint-react/set-state-in-effect, react-hooks/set-state-in-effect -- invalidate lifecycle metadata on id removal; this effect does not depend on run and cannot loop
      setRun(null);
      return undefined;
    }
    let active = true;
    let online = getOnlineSnapshot();
    let recoveryPending = false;
    let recoverable = false;
    let lifecycleStatus: Status = RequestStatus.Loading;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let abort: (() => void) | undefined;
    const update = (nextStatus: Status, error: ApiError | null = null) => {
      if (active) {
        lifecycleStatus = nextStatus;
        setRun({id: offerId, attempt, status: nextStatus, error});
      }
    };
    const load = (remaining: number) => {
      update(RequestStatus.Loading);
      const detail = dispatch(fetchOffer(offerId));
      const nearby = dispatch(fetchNearby(offerId));
      const reviews = dispatch(fetchReviews(offerId));
      abort = () => {
        detail.abort(); nearby.abort(); reviews.abort();
      };
      // Detail 404 is authoritative even while auxiliary requests are pending.
      void detail.then((result) => {
        if (fetchOffer.rejected.match(result) && result.payload?.kind === 'not-found') {
          recoveryPending = false;
          update(RequestStatus.NotFound, result.payload);
        }
      });
      void Promise.all([detail, nearby, reviews]).then(([detailResult, nearbyResult, reviewResult]) => {
        if (!active) {
          return;
        }
        if (fetchOffer.rejected.match(detailResult) && detailResult.payload?.kind === 'not-found') {
          return;
        }
        const failures: (ApiError | undefined)[] = [];
        if (fetchOffer.rejected.match(detailResult)) {
          failures.push(detailResult.payload);
        }
        if (fetchNearby.rejected.match(nearbyResult)) {
          failures.push(nearbyResult.payload);
        }
        if (fetchReviews.rejected.match(reviewResult)) {
          failures.push(reviewResult.payload);
        }
        recoverable = canRetryOffer(failures);
        if (failures.length === 0) {
          recoveryPending = false;
          update(RequestStatus.Success);
        } else if (remaining > 0 && recoverable) {
          timer = setTimeout(() => {
            load(remaining - 1);
          }, RETRY_DELAY_MS);
        } else {
          update(RequestStatus.Error, failures.find((error) => error !== undefined) ?? null);
          if (recoverable && recoveryPending && getOnlineSnapshot()) {
            recoveryPending = false;
            load(OFFER_RETRY_BUDGET);
          }
        }
      });
    };
    const unsubscribe = subscribeOnlineStatus(() => {
      const nextOnline = getOnlineSnapshot();
      if (!online && nextOnline && (lifecycleStatus === RequestStatus.Loading || lifecycleStatus === RequestStatus.Error)) {
        // Keep a reconnect until this run reaches its terminal result, including H2 retries.
        recoveryPending = true;
        if (lifecycleStatus === RequestStatus.Error && recoverable) {
          recoveryPending = false;
          load(OFFER_RETRY_BUDGET);
        }
      }
      online = nextOnline;
    });
    // Starting a new run must invalidate a completed A before a later A→B→A navigation.
    // eslint-disable-next-line @eslint-react/set-state-in-effect -- only lifecycle metadata is reset; server data remains in Redux
    load(OFFER_RETRY_BUDGET);
    return () => {
      active = false;
      unsubscribe();
      clearTimeout(timer);
      abort?.();
    };
  }, [dispatch, offerId, attempt]);

  // A new mount/id/manual attempt hides cached data before passive effects run.
  const current = run?.id === offerId && run?.attempt === attempt;
  let status: Status = RequestStatus.Idle;
  if (offerId) {
    status = current ? run.status : RequestStatus.Loading;
  }
  const ready = status === RequestStatus.Success && offerState.offerId === offerId && reviewState.offerId === offerId;
  return {
    status,
    offer: ready ? offerState.data : null,
    nearby: ready ? offerState.nearby : [],
    reviews: ready ? reviewState.data : [],
    error: current ? run.error : null,
    retry,
  };
}
