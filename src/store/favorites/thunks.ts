import {createAsyncThunk} from '@reduxjs/toolkit';
import axios from 'axios';
import {APIRoute, AuthStatus} from '../../const';
import type {Offer, OfferPreview} from '../../types/offer';
import type {RootState} from '../store';
import {apiFailure, type ApiThunkConfig} from '../offer/thunks';

type Config = ApiThunkConfig & {state: RootState};
export interface FavoriteChange {offerId: string; status: boolean}
export const fetchFavorites = createAsyncThunk<OfferPreview[], undefined, Config>('favorites/fetch', async (_, {extra, signal, rejectWithValue}) => {
  try {
    return (await extra.get<OfferPreview[]>(APIRoute.Favorite, {signal})).data;
  } catch (error) {
    if (axios.isCancel(error)) {
      throw error;
    }
    return rejectWithValue(apiFailure(error));
  }
});
export const toggleFavorite = createAsyncThunk<Offer, FavoriteChange, Config>('favorites/toggle', async ({offerId, status}, {extra, signal, rejectWithValue}) => {
  try {
    return (await extra.post<Offer>(`${APIRoute.Favorite}/${offerId}/${status ? '1' : '0'}`, undefined, {signal})).data;
  } catch (error) {
    if (axios.isCancel(error)) {
      throw error;
    }
    return rejectWithValue(apiFailure(error));
  }
}, {condition: ({offerId}, {getState}) => {
  const state = getState();
  return state.user.authStatus === AuthStatus.Auth && !state.favorites.sync.pending[offerId];
}});
