import {createAsyncThunk} from '@reduxjs/toolkit';
import axios, {type AxiosInstance} from 'axios';
import {APIRoute} from '../../const';
import {normalizeApiError} from '../../services/api';
import type {ApiError} from '../../types/api-error';
import type {Offer, OfferPreview} from '../../types/offer';

export interface ApiThunkConfig {extra: AxiosInstance; rejectValue: ApiError}
export function apiFailure(error: unknown): ApiError {
  if (typeof error === 'object' && error !== null && 'kind' in error && 'message' in error) {
    return error as ApiError;
  }
  return normalizeApiError(error);
}
export const fetchOffer = createAsyncThunk<Offer, string, ApiThunkConfig>('offer/fetch', async (id, {extra, signal, rejectWithValue}) => {
  try {
    return (await extra.get<Offer>(`${APIRoute.Offers}/${id}`, {signal})).data;
  } catch (error) {
    if (axios.isCancel(error)) {
      throw error;
    }
    return rejectWithValue(apiFailure(error));
  }
});
export const fetchNearby = createAsyncThunk<OfferPreview[], string, ApiThunkConfig>('offer/nearby', async (id, {extra, signal, rejectWithValue}) => {
  try {
    return (await extra.get<OfferPreview[]>(`${APIRoute.Offers}/${id}${APIRoute.Nearby}`, {signal})).data;
  } catch (error) {
    if (axios.isCancel(error)) {
      throw error;
    }
    return rejectWithValue(apiFailure(error));
  }
});
