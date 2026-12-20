import axios, {type AxiosInstance} from 'axios';
import {API_JITTER_MAX_MS, REQUEST_TIMEOUT_MS, BACKEND_URL} from '../const';
import {getToken} from './token';
import type {ApiError} from '../types/api-error';

export interface ApiThunkConfig {extra: AxiosInstance; rejectValue: ApiError}

function isApiError(error: unknown): error is ApiError {
  return typeof error === 'object' && error !== null
    && 'kind' in error && typeof error.kind === 'string'
    && ['network', 'server', 'not-found', 'unauthorized', 'validation', 'unknown'].includes(error.kind)
    && 'message' in error && typeof error.message === 'string'
    && (!('status' in error) || error.status === undefined || typeof error.status === 'number');
}

export function normalizeApiError(error: unknown): ApiError {
  if (isApiError(error)) {
    return error;
  }
  if (axios.isAxiosError(error)) {
    if (error.response) {
      const status = error.response.status;
      let kind: ApiError['kind'] = 'unknown';
      if (status === 404) {
        kind = 'not-found';
      } else if (status === 401) {
        kind = 'unauthorized';
      } else if (status === 400 || status === 409) {
        kind = 'validation';
      } else if (status >= 500) {
        kind = 'server';
      }
      return {kind, message: error.message, status};
    }
    return {
      kind: 'network',
      message: error.message,
    };
  }
  return {kind: 'unknown', message: error instanceof Error ? error.message : 'Unknown error'};
}

export function setApiSessionToken(api: AxiosInstance, token: string | null): void {
  api.defaults.headers.common['X-Token'] = token;
}

export function getApiSessionToken(api: AxiosInstance): string | null {
  const token = api.defaults.headers.common['X-Token'];
  return typeof token === 'string' ? token : null;
}

export function createAPI(): AxiosInstance {
  const customUrl = import.meta.env.VITE_API_URL?.trim();
  const api = axios.create({
    // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing -- Empty configuration must use the default API.
    baseURL: customUrl || BACKEND_URL,
    timeout: REQUEST_TIMEOUT_MS,
  });
  api.interceptors.request.use((config) => {
    const token = 'X-Token' in api.defaults.headers.common
      ? getApiSessionToken(api)
      : getToken();
    if (token) {
      config.headers.set('X-Token', token);
    } else {
      config.headers.delete('X-Token');
    }
    return config;
  }, undefined, {synchronous: true});
  api.interceptors.response.use(async (response) => {
    if (import.meta.env.DEV && import.meta.env.VITE_API_JITTER === 'true') {
      await new Promise<void>((resolve) => {
        setTimeout(resolve, Math.random() * API_JITTER_MAX_MS);
      });
    }
    return response;
  }, (error: unknown) => {
    if (axios.isCancel(error)) {
      return Promise.reject(error);
    }
    // Redux receives plain serializable error data rather than an Error instance.
    // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- plain error data is safe to serialize in Redux
    return Promise.reject(normalizeApiError(error));
  });
  return api;
}
