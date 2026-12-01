import {createAsyncThunk} from '@reduxjs/toolkit';
import axios, {type AxiosInstance} from 'axios';
import {APIRoute} from '../../const';
import {normalizeApiError} from '../../services/api';
import {saveToken} from '../../services/token';
import type {ApiError} from '../../types/api-error';
import type {AuthInfo, Credentials, UserProfile} from '../../types/user';
import {fetchOffers} from '../offers/api-actions';

interface ThunkConfig {extra: AxiosInstance; rejectValue: ApiError; state: {user: {requestId: string | null}}}
function failure(error: unknown): ApiError {
  if (typeof error === 'object' && error !== null && 'kind' in error && 'message' in error) {
    return error as ApiError;
  }
  return normalizeApiError(error);
}
function profile({token: _token, ...user}: AuthInfo): UserProfile {
  return user;
}

export const checkAuth = createAsyncThunk<UserProfile, undefined, ThunkConfig>('user/checkAuth', async (_, {extra, signal, requestId, getState, dispatch, rejectWithValue}) => {
  try {
    const {data} = await extra.get<AuthInfo>(APIRoute.Login, {signal});
    if (getState().user.requestId === requestId) {
      void dispatch(fetchOffers());
    }
    return profile(data);
  } catch (error) {
    if (axios.isCancel(error)) {
      throw error;
    }
    return rejectWithValue(failure(error));
  }
});
export const login = createAsyncThunk<UserProfile, Credentials, ThunkConfig>('user/login', async (credentials, {extra, signal, requestId, getState, dispatch, rejectWithValue}) => {
  try {
    const {data} = await extra.post<AuthInfo>(APIRoute.Login, credentials, {signal});
    if (getState().user.requestId === requestId) {
      saveToken(data.token);
      void dispatch(fetchOffers());
    }
    return profile(data);
  } catch (error) {
    if (axios.isCancel(error)) {
      throw error;
    }
    return rejectWithValue(failure(error));
  }
});
export const logout = createAsyncThunk<undefined, undefined, ThunkConfig>('user/logout', async (_, {extra, signal, rejectWithValue}) => {
  try {
    await extra.delete(APIRoute.Logout, {signal}); return undefined;
  } catch (error) {
    if (axios.isCancel(error)) {
      throw error;
    }
    return rejectWithValue(failure(error));
  }
});
