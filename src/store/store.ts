import {createListenerMiddleware, configureStore} from '@reduxjs/toolkit';
import type {AxiosInstance} from 'axios';
import {createAPI} from '../services/api';
import {NameSpace} from '../const';
import {userSlice} from './user/user';
import {notificationsSlice} from './notifications/notifications';
import {isUnauthorized, sessionEnded} from './user/session';
import {logout} from './user/thunks';
import {dropToken} from '../services/token';
import {offersSlice} from './offers/offers';

export function createStore(api: AxiosInstance = createAPI()) {
  const listener = createListenerMiddleware();
  listener.startListening({
    predicate: (action) => isUnauthorized(action) || logout.fulfilled.match(action),
    effect: (_, {dispatch}) => {
      dropToken(); dispatch(sessionEnded());
    },
  });
  return configureStore({
    reducer: {[NameSpace.Offers]: offersSlice.reducer, user: userSlice.reducer, notifications: notificationsSlice.reducer},
    middleware: (getDefaultMiddleware) => getDefaultMiddleware({thunk: {extraArgument: api}}).prepend(listener.middleware),
  });
}

export type AppStore = ReturnType<typeof createStore>;
export type RootState = ReturnType<AppStore['getState']>;
export type AppDispatch = AppStore['dispatch'];
