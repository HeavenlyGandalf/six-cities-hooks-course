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

type GetState = () => RootState;
const completions = new WeakMap<GetState, Map<string, Promise<boolean>>>();

async function runFavoriteQueue(offerId: string, owner: string, dispatch: AppDispatch, getState: GetState): Promise<boolean> {
  for (;;) {
    const intent = getState().favorites.sync.intents[offerId];
    if (intent?.owner !== owner) {
      return false;
    }
    if (intent.desired === intent.confirmed) {
      dispatch(favoriteSettled({offerId, owner, failed: false}));
      return true;
    }
    const result = await dispatch(toggleFavorite({offerId, status: intent.desired, coordinated: true}));
    const latest = getState().favorites.sync.intents[offerId];
    if (latest?.owner !== owner) {
      return false;
    }
    if (latest.stopped) {
      dispatch(favoriteSettled({offerId, owner, failed: false}));
      return false;
    }
    if (latest.version === intent.version) {
      const succeeded = toggleFavorite.fulfilled.match(result);
      dispatch(favoriteSettled({offerId, owner, failed: toggleFavorite.rejected.match(result) && !result.meta.aborted}));
      return succeeded;
    }
  }
}

export const requestFavoriteToggle = (offerId: string, fallback: boolean) => (dispatch: AppDispatch, getState: GetState): Promise<boolean> => {
  const state = getState();
  if (state.user.authStatus !== AuthStatus.Auth || state.favorites.sync.logoutRequestId) {
    return Promise.resolve(false);
  }
  let requests = completions.get(getState);
  if (!requests) {
    requests = new Map();
    completions.set(getState, requests);
  }
  const previous = state.favorites.sync.intents[offerId];
  const owner = previous?.owner ?? nanoid();
  const current = previous?.desired ?? fallback;
  dispatch(favoriteIntent({offerId, owner, status: !current, confirmed: current}));
  if (previous) {
    return requests.get(owner) ?? Promise.resolve(false);
  }
  const pending = runFavoriteQueue(offerId, owner, dispatch, getState).finally(() => {
    requests.delete(owner);
  });
  requests.set(owner, pending);
  return pending;
};
