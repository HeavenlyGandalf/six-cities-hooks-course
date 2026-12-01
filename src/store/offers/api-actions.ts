import {createAsyncThunk} from '@reduxjs/toolkit';
import axios, {type AxiosInstance} from 'axios';
import {APIRoute, NameSpace} from '../../const';
import type {OfferPreview} from '../../types/offer';
import type {ApiError} from '../../types/api-error';
import {normalizeApiError} from '../../services/api';

export const fetchOffers = createAsyncThunk<OfferPreview[], undefined, {
  extra: AxiosInstance;
  rejectValue: ApiError;
}>(`${NameSpace.Offers}/fetchOffers`, async (_, {extra: api, signal, rejectWithValue}) => {
  try {
    const {data} = await api.get<OfferPreview[]>(APIRoute.Offers, {signal});
    return data;
  } catch (error) {
    if (axios.isCancel(error)) {
      throw error;
    }
    // The interceptor already produces a serializable error; injected clients may not.
    if (typeof error === 'object' && error !== null && 'kind' in error && 'message' in error) {
      return rejectWithValue(error as ApiError);
    }
    return rejectWithValue(normalizeApiError(error));
  }
});
