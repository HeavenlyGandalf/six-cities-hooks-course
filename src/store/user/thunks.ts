import {createAsyncThunk, type ThunkAction, type UnknownAction} from '@reduxjs/toolkit';
import axios, {type AxiosInstance} from 'axios';
import {APIRoute} from '../../const';
import {getApiSessionToken, normalizeApiError, setApiSessionToken} from '../../services/api';
import {getToken, saveToken} from '../../services/token';
import type {ApiError} from '../../types/api-error';
import type {AuthInfo, Credentials, UserProfile} from '../../types/user';
import {sessionEnded} from './session';
import type {RootState} from '../store';
import {fetchOffers} from '../offers/api-actions';

interface ThunkConfig {extra: AxiosInstance; rejectValue: ApiError; state: {user: {requestId: string | null}}}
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
    return rejectWithValue(normalizeApiError(error));
  }
});
export const login = createAsyncThunk<UserProfile, Credentials, ThunkConfig>('user/login', async (credentials, {extra, signal, requestId, getState, dispatch, rejectWithValue}) => {
  try {
    const {data} = await extra.post<AuthInfo>(APIRoute.Login, credentials, {signal});
    if (getState().user.requestId === requestId) {
      saveToken(data.token);
      setApiSessionToken(extra, data.token);
      void dispatch(fetchOffers());
    }
    return profile(data);
  } catch (error) {
    if (axios.isCancel(error)) {
      throw error;
    }
    return rejectWithValue(normalizeApiError(error));
  }
});
export const logout = createAsyncThunk<undefined, undefined, ThunkConfig>('user/logout', async (_, {extra, signal, rejectWithValue}) => {
  try {
    await extra.delete(APIRoute.Logout, {signal});
    return undefined;
  } catch (error) {
    if (axios.isCancel(error)) {
      throw error;
    }
    return rejectWithValue(normalizeApiError(error));
  }
});

export const synchronizeSession = (): ThunkAction<Promise<boolean>, RootState, AxiosInstance, UnknownAction> => async (dispatch, _getState, api) => {
  const token = getToken();
  if (getApiSessionToken(api) === token) {
    return false;
  }
  dispatch(sessionEnded({reauthenticate: Boolean(token)}));
  setApiSessionToken(api, token);
  if (token) {
    await dispatch(checkAuth());
  } else {
    await dispatch(fetchOffers());
  }
  return true;
};
