import {createAsyncThunk} from '@reduxjs/toolkit';
import axios from 'axios';
import {APIRoute} from '../../const';
import {normalizeApiError, type ApiThunkConfig} from '../../services/api';
import type {Offer, OfferPreview} from '../../types/offer';

export const fetchOffer = createAsyncThunk<Offer, string, ApiThunkConfig>('offer/fetch', async (id, {extra, signal, rejectWithValue}) => {
  try {
    return (await extra.get<Offer>(`${APIRoute.Offers}/${id}`, {signal})).data;
  } catch (error) {
    if (axios.isCancel(error)) {
      throw error;
    }
    return rejectWithValue(normalizeApiError(error));
  }
});
export const fetchNearby = createAsyncThunk<OfferPreview[], string, ApiThunkConfig>('offer/nearby', async (id, {extra, signal, rejectWithValue}) => {
  try {
    return (await extra.get<OfferPreview[]>(`${APIRoute.Offers}/${id}${APIRoute.Nearby}`, {signal})).data;
  } catch (error) {
    if (axios.isCancel(error)) {
      throw error;
    }
    return rejectWithValue(normalizeApiError(error));
  }
});
