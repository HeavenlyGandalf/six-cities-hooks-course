import type {ActionFunctionArgs, LoaderFunctionArgs} from 'react-router';
import {AuthStatus, RETRY_DELAY_MS} from '../const';
import {canRetryOffer, OFFER_RETRY_BUDGET} from '../utils/offer-retry';
import type {AppStore} from '../store/store';
import {fetchNearby, fetchOffer} from '../store/offer/thunks';
import {fetchReviews, postReview} from '../store/reviews/thunks';
import {requestFavoriteToggle} from '../store/favorites/thunks';
import {isReviewValid} from '../utils/review';
import {getOnlineSnapshot, subscribeOnlineStatus} from '../hooks/use-online-status/use-online-status';

export interface MutationResult {ok: boolean; error?: string}

function abortError() {
  return new DOMException('Navigation cancelled', 'AbortError');
}

function delay(signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    // eslint-disable-next-line prefer-const -- callback closes over the timer assigned after its declaration.
    let timer: ReturnType<typeof setTimeout>;
    const abort = () => {
      clearTimeout(timer);
      reject(abortError());
    };
    timer = setTimeout(() => {
      signal.removeEventListener('abort', abort);
      resolve();
    }, RETRY_DELAY_MS);
    signal.addEventListener('abort', abort, {once: true});
    if (signal.aborted) {
      abort();
    }
  });
}

export function createOfferLoader(store: AppStore) {
  return async ({params, request}: LoaderFunctionArgs) => {
    if (!params.id) {
      // eslint-disable-next-line @typescript-eslint/only-throw-error -- React Router handles thrown HTTP Responses in errorElement.
      throw new Response(null, {status: 404});
    }
    const {signal} = request;
    let online = getOnlineSnapshot();
    const recovery = {pending: false};
    const unsubscribe = subscribeOnlineStatus(() => {
      const nextOnline = getOnlineSnapshot();
      recovery.pending ||= !online && nextOnline;
      online = nextOnline;
    });
    try {
      let remaining = OFFER_RETRY_BUDGET;
      for (;;) {
        if (signal.aborted) {
          throw abortError();
        }
        const detail = store.dispatch(fetchOffer(params.id, {signal}));
        const nearby = store.dispatch(fetchNearby(params.id, {signal}));
        const reviews = store.dispatch(fetchReviews(params.id, {signal}));
        try {
          // An authoritative detail 404 releases the route without waiting for background GETs.
          const authoritativeDetail = detail.then((result) => {
            if (fetchOffer.rejected.match(result) && result.payload?.kind === 'not-found') {
              // eslint-disable-next-line @typescript-eslint/only-throw-error -- React Router handles thrown HTTP Responses in errorElement.
              throw new Response(null, {status: 404});
            }
            return result;
          });
          const [detailResult, nearbyResult, reviewsResult] = await Promise.all([authoritativeDetail, nearby, reviews]);
          if (request.signal.aborted) {
            throw abortError();
          }
          const failures = [
            ...(fetchOffer.rejected.match(detailResult) ? [detailResult.payload] : []),
            ...(fetchNearby.rejected.match(nearbyResult) ? [nearbyResult.payload] : []),
            ...(fetchReviews.rejected.match(reviewsResult) ? [reviewsResult.payload] : []),
          ];
          if (!failures.length) {
            return null;
          }
          if (remaining > 0 && canRetryOffer(failures)) {
            remaining -= 1;
            await delay(signal);
          } else if (canRetryOffer(failures) && recovery.pending && getOnlineSnapshot()) {
            recovery.pending = false;
            remaining = OFFER_RETRY_BUDGET;
          } else {
            // eslint-disable-next-line @typescript-eslint/only-throw-error -- React Router handles thrown HTTP Responses in errorElement.
            throw Response.json({recoverable: canRetryOffer(failures)}, {status: 503});
          }
        } finally {
          detail.abort(); nearby.abort(); reviews.abort();
        }
      }
    } finally {
      unsubscribe();
    }
  };
}

export function createOfferAction(store: AppStore) {
  return async ({request}: ActionFunctionArgs): Promise<MutationResult> => {
    const session = store.getState().user;
    let data: FormData;
    try {
      data = await request.formData();
    } catch {
      return {ok: false, error: 'Invalid form data'};
    }
    const offerId = data.get('offerId');
    const intent = data.get('intent');
    const state = store.getState();
    if (session !== state.user || typeof offerId !== 'string' || !offerId.trim() || state.user.authStatus !== AuthStatus.Auth || state.favorites.sync.logoutRequestId) {
      return {ok: false, error: 'Invalid session or offer'};
    }
    if (intent === 'favorite') {
      const fallback = data.get('isFavorite');
      if (fallback !== 'true' && fallback !== 'false') {
        return {ok: false, error: 'Invalid favorite value'};
      }
      const succeeded = await store.dispatch(requestFavoriteToggle(offerId, fallback === 'true'));
      if (session !== store.getState().user) {
        return {ok: false, error: 'Session changed'};
      }
      return succeeded ? {ok: true} : {ok: false, error: 'Favorite could not be updated'};
    }
    const rating = Number(data.get('rating'));
    const text = data.get('text');
    if (intent !== 'review' || typeof text !== 'string' || !isReviewValid(rating, text)) {
      return {ok: false, error: 'Invalid review'};
    }
    try {
      await store.dispatch(postReview({offerId, rating, comment: text})).unwrap();
      return session === store.getState().user ? {ok: true} : {ok: false, error: 'Session changed'};
    } catch {
      return {ok: false, error: 'Review could not be sent'};
    }
  };
}
