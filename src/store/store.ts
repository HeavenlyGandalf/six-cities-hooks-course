import {configureStore} from '@reduxjs/toolkit';
import type {AxiosInstance} from 'axios';
import {createAPI} from '../services/api';
import {NameSpace} from '../const';
import {offersSlice} from './offers/offers';

export function createStore(api: AxiosInstance = createAPI()) {
  return configureStore({
    reducer: {[NameSpace.Offers]: offersSlice.reducer},
    middleware: (getDefaultMiddleware) => getDefaultMiddleware({thunk: {extraArgument: api}}),
  });
}

export type AppStore = ReturnType<typeof createStore>;
export type RootState = ReturnType<AppStore['getState']>;
export type AppDispatch = AppStore['dispatch'];
