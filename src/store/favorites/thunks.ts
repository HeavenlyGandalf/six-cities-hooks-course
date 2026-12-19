import {createAsyncThunk, nanoid} from '@reduxjs/toolkit';
import axios from 'axios';
import {APIRoute, AuthStatus} from '../../const';
import type {Offer, OfferPreview} from '../../types/offer';
import type {AppDispatch, RootState} from '../store';
import {favoriteIntent, favoriteSettled} from './intent';
import {normalizeApiError, type ApiThunkConfig} from '../../services/api';

type Config = ApiThunkConfig & {state: RootState};
export interface FavoriteChange {offerId: string; status: boolean; coordinated?: boolean}
export const fetchFavorites = createAsyncThunk<OfferPreview[], undefined, Config>('favorites/fetch', async (_, {extra, signal, rejectWithValue}) => {
  try {
    return (await extra.get<OfferPreview[]>(APIRoute.Favorite, {signal})).data;
  } catch (error) {
    if (axios.isCancel(error)) {
      throw error;
    }
    return rejectWithValue(normalizeApiError(error));
  }
});
export const toggleFavorite = createAsyncThunk<Offer, FavoriteChange, Config>('favorites/toggle', async ({offerId, status}, {extra, signal, rejectWithValue}) => {
  try {
    return (await extra.post<Offer>(`${APIRoute.Favorite}/${offerId}/${status ? '1' : '0'}`, undefined, {signal})).data;
  } catch (error) {
    if (axios.isCancel(error)) {
      throw error;
    }
    return rejectWithValue(normalizeApiError(error));
  }
}, {condition: ({offerId}, {getState}) => {
  const state = getState();
  return state.user.authStatus === AuthStatus.Auth && !state.favorites.sync.logoutRequestId && !state.favorites.sync.pending[offerId];
}});

// The running thunk owns no global registry: ownership and the latest intent live in Redux.
export const requestFavoriteToggle = (offerId: string, fallback: boolean) => async (dispatch: AppDispatch, getState: () => RootState) => {
  const state = getState();
  if (state.user.authStatus !== AuthStatus.Auth || state.favorites.sync.logoutRequestId) {
    return;
  }
  const previous = state.favorites.sync.intents[offerId];
  const owner = previous?.owner ?? nanoid();
  const current = previous?.desired ?? fallback;
  dispatch(favoriteIntent({offerId, owner, status: !current, confirmed: current}));
  if (previous) {
    return;
  }
  for (;;) {
    const intent = getState().favorites.sync.intents[offerId];
    if (intent?.owner !== owner) {
      return;
    }
    if (intent.desired === intent.confirmed) {
      dispatch(favoriteSettled({offerId, owner, failed: false}));
      return;
    }
    const result = await dispatch(toggleFavorite({offerId, status: intent.desired, coordinated: true}));
    const latest = getState().favorites.sync.intents[offerId];
    if (latest?.owner !== owner) {
      return;
    }
    if (latest.stopped) {
      dispatch(favoriteSettled({offerId, owner, failed: false}));
      return;
    }
    if (latest.version === intent.version) {
      dispatch(favoriteSettled({offerId, owner, failed: toggleFavorite.rejected.match(result) && !result.meta.aborted}));
      return;
    }
  }
};
