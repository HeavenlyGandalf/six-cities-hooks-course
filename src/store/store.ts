import {recentlyViewedSlice} from './recently-viewed/recently-viewed';
import {combineReducers, createListenerMiddleware, configureStore} from '@reduxjs/toolkit';
import type {AxiosInstance} from 'axios';
import {createAPI} from '../services/api';
import {NameSpace} from '../const';
import {userSlice} from './user/user';
import {notificationsSlice} from './notifications/notifications';
import {isUnauthorized, sessionEnded} from './user/session';
import {logout} from './user/thunks';
import {checkAuth, login} from './user/thunks';
import {fetchOffers} from './offers/api-actions';
import {dropToken} from '../services/token';
import {citySlice} from './city/city';
import {offersSlice} from './offers/offers';
import {offerSlice} from './offer/offer';
import {favoritesSlice} from './favorites/favorites';
import {fetchFavorites, toggleFavorite} from './favorites/thunks';
import {reviewsSlice} from './reviews/reviews';
import {fetchOffer, fetchNearby} from './offer/thunks';
import {fetchReviews, postReview} from './reviews/thunks';

export function createStore(api: AxiosInstance = createAPI()) {
  const listener = createListenerMiddleware<RootState>();
  listener.startListening({
    predicate: (action) => isUnauthorized(action) || logout.fulfilled.match(action),
    effect: (action, {dispatch, getOriginalState}) => {
      const previous = getOriginalState();
      if ((checkAuth.rejected.match(action) || login.rejected.match(action) || logout.fulfilled.match(action) || logout.rejected.match(action)) && previous.user.requestId !== action.meta.requestId) {
        return;
      }
      if (fetchOffers.rejected.match(action) && previous.offers.requestId !== action.meta.requestId) {
        return;
      }
      if (fetchOffer.rejected.match(action) && previous.offer.sessionRequestId !== action.meta.requestId) {
        return;
      }
      if (fetchNearby.rejected.match(action) && previous.offer.nearbySessionRequestId !== action.meta.requestId) {
        return;
      }
      if (fetchReviews.rejected.match(action) && previous.reviews.sessionRequestId !== action.meta.requestId) {
        return;
      }
      if (postReview.rejected.match(action) && previous.reviews.pendingPosts[action.meta.arg.offerId] !== action.meta.requestId) {
        return;
      }
      if (fetchFavorites.rejected.match(action) && previous.favorites.requestId !== action.meta.requestId) {
        return;
      }
      if (toggleFavorite.rejected.match(action) && previous.favorites.sync.pending[action.meta.arg.offerId]?.requestId !== action.meta.requestId) {
        return;
      }
      dropToken(); dispatch(sessionEnded());
    },
  });
  const reducer = combineReducers({recentlyViewed: recentlyViewedSlice.reducer, city: citySlice.reducer, favorites: favoritesSlice.reducer, [NameSpace.Offers]: offersSlice.reducer, user: userSlice.reducer, notifications: notificationsSlice.reducer, offer: offerSlice.reducer, reviews: reviewsSlice.reducer});
  return configureStore({
    reducer: (state: RootState | undefined, action) => {
      const next = reducer(state, action);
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
export interface RootState {
  recentlyViewed: ReturnType<typeof recentlyViewedSlice.reducer>;
  city: ReturnType<typeof citySlice.reducer>;
  favorites: ReturnType<typeof favoritesSlice.reducer>;
  offer: ReturnType<typeof offerSlice.reducer>;
  reviews: ReturnType<typeof reviewsSlice.reducer>;
  offers: ReturnType<typeof offersSlice.reducer>;
  user: ReturnType<typeof userSlice.reducer>;
  notifications: ReturnType<typeof notificationsSlice.reducer>;
}
export type AppDispatch = AppStore['dispatch'];
