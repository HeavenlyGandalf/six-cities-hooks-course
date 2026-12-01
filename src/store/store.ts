import {createListenerMiddleware, configureStore} from '@reduxjs/toolkit';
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
import {offersSlice} from './offers/offers';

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
      dropToken(); dispatch(sessionEnded());
    },
  });
  return configureStore({
    reducer: {[NameSpace.Offers]: offersSlice.reducer, user: userSlice.reducer, notifications: notificationsSlice.reducer},
    middleware: (getDefaultMiddleware) => getDefaultMiddleware({thunk: {extraArgument: api}}).prepend(listener.middleware),
  });
}

export type AppStore = ReturnType<typeof createStore>;
export interface RootState {
  offers: ReturnType<typeof offersSlice.reducer>;
  user: ReturnType<typeof userSlice.reducer>;
  notifications: ReturnType<typeof notificationsSlice.reducer>;
}
export type AppDispatch = AppStore['dispatch'];
