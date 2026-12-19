import {recentlyViewedSlice} from './recently-viewed/recently-viewed';
import {combineReducers, createListenerMiddleware, configureStore, type UnknownAction} from '@reduxjs/toolkit';
import type {AxiosInstance} from 'axios';
import {createAPI, getApiSessionToken, setApiSessionToken} from '../services/api';
import {NameSpace} from '../const';
import {userSlice} from './user/user';
import {notificationsSlice} from './notifications/notifications';
import {isUnauthorized, sessionEnded} from './user/session';
import {checkAuth, login, logout} from './user/thunks';
import {fetchOffers} from './offers/api-actions';
import {dropToken, getToken} from '../services/token';
import {citySlice} from './city/city';
import {offersSlice} from './offers/offers';
import {offerSlice} from './offer/offer';
import {favoritesSlice} from './favorites/favorites';
import {fetchFavorites, toggleFavorite} from './favorites/thunks';
import {reviewsSlice} from './reviews/reviews';
import {fetchOffer, fetchNearby} from './offer/thunks';
import {fetchReviews, postReview} from './reviews/thunks';

const combinedReducer = combineReducers({
  recentlyViewed: recentlyViewedSlice.reducer,
  city: citySlice.reducer,
  favorites: favoritesSlice.reducer,
  [NameSpace.Offers]: offersSlice.reducer,
  user: userSlice.reducer,
  notifications: notificationsSlice.reducer,
  offer: offerSlice.reducer,
  reviews: reviewsSlice.reducer,
});
export type RootState = ReturnType<typeof combinedReducer>;

function ownsSessionRequest(previous: RootState, action: UnknownAction): boolean {
  if ((checkAuth.rejected.match(action) || login.rejected.match(action) || logout.fulfilled.match(action) || logout.rejected.match(action)) && previous.user.requestId !== action.meta.requestId) {
    return false;
  }
  if (fetchOffers.rejected.match(action) && previous.offers.requestId !== action.meta.requestId) {
    return false;
  }
  if (fetchOffer.rejected.match(action) && previous.offer.sessionRequestId !== action.meta.requestId) {
    return false;
  }
  if (fetchNearby.rejected.match(action) && previous.offer.nearbySessionRequestId !== action.meta.requestId) {
    return false;
  }
  if (fetchReviews.rejected.match(action) && previous.reviews.sessionRequestId !== action.meta.requestId) {
    return false;
  }
  if (postReview.rejected.match(action) && previous.reviews.pendingPosts[action.meta.arg.offerId] !== action.meta.requestId) {
    return false;
  }
  if (fetchFavorites.rejected.match(action) && previous.favorites.requestId !== action.meta.requestId) {
    return false;
  }
  if (toggleFavorite.rejected.match(action) && previous.favorites.sync.pending[action.meta.arg.offerId]?.requestId !== action.meta.requestId) {
    return false;
  }
  return true;
}

export function createStore(api: AxiosInstance = createAPI()) {
  setApiSessionToken(api, getToken());
  const listener = createListenerMiddleware<RootState>();
  listener.startListening({
    predicate: (action) => isUnauthorized(action) || logout.fulfilled.match(action),
    effect: (action, {dispatch, getOriginalState}) => {
      if (!ownsSessionRequest(getOriginalState(), action)) {
        return;
      }
      const token = getToken();
      if (getApiSessionToken(api) !== token) {
        dispatch(sessionEnded({reauthenticate: Boolean(token)}));
        return;
      }
      dropToken();
      setApiSessionToken(api, null);
      dispatch(sessionEnded());
    },
  });
  return configureStore({
    reducer: (state: RootState | undefined, action) => {
      const next = combinedReducer(state, action);
      // Ownership must be read before the user reducer clears the request id.
      return state && (
        (logout.rejected.match(action) && state.user.requestId !== action.meta.requestId) ||
        (postReview.rejected.match(action) && state.reviews.pendingPosts[action.meta.arg.offerId] !== action.meta.requestId)
      )
        ? {...next, notifications: state.notifications}
        : next;
    },
    middleware: (getDefaultMiddleware) => getDefaultMiddleware({thunk: {extraArgument: api}}).prepend(listener.middleware),
  });
}

export type AppStore = ReturnType<typeof createStore>;
export type AppDispatch = AppStore['dispatch'];
